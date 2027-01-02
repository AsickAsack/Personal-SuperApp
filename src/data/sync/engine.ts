import { uuidFrom } from "@/lib/uuid";
import type { SqlDb, Statement } from "../db";
import type { CleanupServer } from "../fileCleanup";
import type { ByteStore } from "../files";
import { createApi, serverUrl, ServerError, Unreachable, type Api, type ChangePage, type ServerInfo } from "./api";
import type { Clock } from "./clock";
import { createSealer, lockSecret, randomBytes, toBase64, unlockSecret, type Sealer } from "./crypto";
import { merge } from "./merge";
import { createTriggers, dropTriggers, enqueueAll, readSchema, SYNCED, type Row, type Schema } from "./tables";

export type SyncPhase =
  | "local" // 서버 없이 이 기기에만 저장
  | "syncing"
  | "synced"
  | "offline" // 서버에 닿지 못함. 저절로 다시 시도한다
  | "revoked" // 서버에서 이 기기를 뺌. 다시 연결해야 한다
  | "error"; // 그 밖의 실패. 저절로 다시 시도한다

export interface SyncStatus {
  phase: SyncPhase;
  server: string | null;
  /** 마지막으로 서버와 같아진 시각 */
  syncedAt: number | null;
  error: string | null;
}
/** 다른 기기에서 온 변경. 표 이름 → 바뀐 행 id */
export type RemoteChanges = Map<string, Set<string>>;

interface State {
  server: string;
  device_id: string;
  token: string;
  secret: string;
  cursor: string;
  schema: string;
  changes: number;
  clock: number;
  synced_at: number;
}
interface Pending {
  tbl: string;
  row_id: string;
  version: number;
  base: string | null;
}

const PUSH_ROWS = 300;
const PUSH_CHARS = 8_000_000;
const WAIT_SECONDS = 50;
/** 고친 뒤 이만큼 조용하면 올린다. 계속 쓰고 있으면 MAX_DELAY마다 올린다. */
const DELAY = 1000;
const MAX_DELAY = 5000;
const RETRY = [2, 5, 15, 30, 60].map((s) => s * 1000);

interface Options {
  db: SqlDb;
  files: ByteStore;
  clock: Clock;
  /** 시험에서 바꿔 끼운다. */
  connectTo?: (server: string, token?: string) => Api;
}

/**
 * 서버와 내용을 맞춘다. 화면과 저장소는 언제나 이 기기의 SQLite만 읽고 쓰고, 여기서 뒤따라 맞춘다.
 * 순서는 git과 같다. 먼저 받아서 합치고, 서버의 끝과 같아졌을 때만 올린다.
 */
export function createSync({ db, files, clock, connectTo = createApi }: Options) {
  let status: SyncStatus = { phase: "local", server: null, syncedAt: null, error: null };
  let session: { api: Api; sealer: Sealer; schema: Schema; deviceId: string } | undefined;
  /** 연결을 끊거나 바꾸면 달라진다. 돌던 반복은 자기 번호가 아니면 멈춘다. */
  let run = 0;
  let idle: AbortController | undefined;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstChange = 0;
  const statusListeners = new Set<() => void>();
  const remoteListeners = new Set<(changes: RemoteChanges) => void>();

  const setStatus = (next: Partial<SyncStatus>) => {
    status = { ...status, ...next };
    statusListeners.forEach((l) => l());
  };
  const readState = async () => (await db.select<State>("SELECT * FROM sync_state"))[0] as State | undefined;
  const wake = () => idle?.abort();

  /** 그 사이 사용자가 고쳤으면 전체를 물린다(changes는 NOT NULL이다). 방금 고친 것을 받은 내용이 덮지 않는다. */
  const begin = (changes: number): Statement => ["UPDATE sync_state SET applying = 1, changes = CASE WHEN changes = $1 THEN changes END", [changes]];

  // 연결 ------------------------------------------------------------------

  /** 트리거를 지금 스키마에 맞춘다. 앱이 새 버전이 되어 표나 열이 늘었으면 예전에 모르고 지나친 것을 다시 받는다. */
  async function prepare(state: State) {
    const schema = await readSchema(db);
    const text = JSON.stringify(schema);
    if (state.schema === text) return schema;
    const known = Object.keys(JSON.parse(state.schema) as Schema);
    await db.batch([
      ...dropTriggers(),
      ...createTriggers(schema),
      ...enqueueAll(Object.keys(schema).filter((t) => !known.includes(t))),
      ["UPDATE sync_state SET schema = $1, cursor = '0'", [text]],
    ]);
    return schema;
  }

  async function open(state: State) {
    clock.saw(state.clock);
    session = { api: connectTo(state.server, state.token), sealer: await createSealer(state.secret), schema: await prepare(state), deviceId: state.device_id };
    setStatus({ phase: "syncing", server: state.server, syncedAt: state.synced_at || null, error: null });
  }

  async function adopt(server: string, device: { deviceId: string; token: string }, secret: string) {
    await close();
    const schema = await readSchema(db);
    await db.batch([
      ...dropTriggers(),
      ["DELETE FROM sync_state"], ["DELETE FROM sync_outbox"], ["DELETE FROM sync_extra"],
      ["INSERT INTO sync_state (id, server, device_id, token, secret, schema, clock) VALUES (1, $1, $2, $3, $4, $5, $6)",
        [server, device.deviceId, device.token, secret, JSON.stringify(schema), clock.last()]],
      ...createTriggers(schema),
      ...enqueueAll(Object.keys(schema)),
    ]);
    await start();
  }

  /** 돌던 반복을 멈춘다. */
  async function close() {
    run++;
    wake();
    clearTimeout(timer);
    session = undefined;
    await running;
  }

  // 받기 ------------------------------------------------------------------

  async function apply(page: ChangePage) {
    const { sealer, schema } = session!;
    const received = await Promise.all(page.records.map(async ({ key, data }) => {
      const at = key.indexOf(":");
      return { table: key.slice(0, at), id: key.slice(at + 1), remote: await sealer.openRow<Row>(key, data) };
    }));
    // 사용자가 그 사이에 고쳤으면 다시 읽어서 합친다.
    for (let attempt = 0; ; attempt++) {
      const state = (await readState())!;
      const { statements, changes } = await plan(received.filter((r) => r.table in schema));
      // 이 버전이 모르는 표가 있다는 것만 적어 둔다. 내용은 앱이 새 버전이 되면 다시 받는다.
      for (const table of new Set(received.map((r) => r.table).filter((t) => !(t in schema)))) statements.push(["INSERT INTO sync_extra (tbl, row_id, data) VALUES ($1, '', '{}') ON CONFLICT DO NOTHING", [table]]);
      try {
        await db.batch([begin(state.changes), ...statements, ["UPDATE sync_state SET applying = 0, cursor = $1, clock = $2", [page.cursor, clock.last()]]]);
      } catch (error) {
        if (attempt < 20 && (await readState())?.changes !== state.changes) continue;
        throw error;
      }
      if (changes.size) remoteListeners.forEach((l) => l(changes));
      return;
    }
  }

  async function plan(received: { table: string; id: string; remote: Row }[]) {
    const { schema } = session!;
    const statements: Statement[] = [];
    const changes: RemoteChanges = new Map();
    for (const table of new Set(received.map((r) => r.table))) {
      const spec = SYNCED[table];
      const columns = schema[table];
      const mine = received.filter((r) => r.table === table);
      const ids = JSON.stringify(mine.map((r) => r.id));
      const rows = await db.select<Row>(`SELECT ${columns.join(", ")} FROM ${table} WHERE id IN (SELECT value FROM json_each($1))`, [ids]);
      const outbox = await db.select<Pending>("SELECT * FROM sync_outbox WHERE tbl = $1 AND row_id IN (SELECT value FROM json_each($2))", [table, ids]);
      const localRows = new Map(rows.map((r) => [r.id as string, r]));
      const pending = new Map(outbox.map((p) => [p.row_id, p]));

      for (const { id, remote: full } of mine) {
        clock.saw(Number(full.updated_at));
        const known = Object.fromEntries(Object.entries(full).filter(([c]) => columns.includes(c)));
        const unknown = Object.fromEntries(Object.entries(full).filter(([c]) => !columns.includes(c)));
        statements.push(
          Object.keys(unknown).length
            ? ["INSERT INTO sync_extra (tbl, row_id, data) VALUES ($1, $2, $3) ON CONFLICT (tbl, row_id) DO UPDATE SET data = excluded.data", [table, id, JSON.stringify(unknown)]]
            : ["DELETE FROM sync_extra WHERE tbl = $1 AND row_id = $2", [table, id]],
        );
        const local = localRows.get(id);
        const change = pending.get(id);
        let next = known;
        if (local && change) {
          const merged = merge(spec, change.base && JSON.parse(change.base), local, known);
          next = merged.row;
          statements.push(
            merged.dirty
              ? ["UPDATE sync_outbox SET base = $1 WHERE tbl = $2 AND row_id = $3", [JSON.stringify({ ...local, ...known }), table, id]]
              : ["DELETE FROM sync_outbox WHERE tbl = $1 AND row_id = $2", [table, id]],
          );
          if (merged.lost && merged.lost.content !== "[]") statements.push(...(await keepVersion(id, merged.lost)));
        }
        if (local && Object.entries(next).every(([c, v]) => local[c] === v)) continue;
        const write = { ...next, ...spec.derived?.from({ ...local, ...next }) };
        const names = Object.keys(write);
        statements.push([
          `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(", ")})
           ON CONFLICT (id) DO UPDATE SET ${names.map((n) => `${n} = excluded.${n}`).join(", ")}`,
          Object.values(write),
        ]);
        changes.set(table, (changes.get(table) ?? new Set()).add(id));
      }
    }
    return { statements, changes };
  }

  /** 밀린 글을 이전 버전으로 남기고 올릴 것에 넣는다. */
  async function keepVersion(noteId: string, lost: Row): Promise<Statement[]> {
    const id = await uuidFrom("conflict", noteId, String(lost.edited_at), String(lost.content), String(lost.title));
    return [
      [`INSERT INTO note_versions (id, note_id, title, content, reason, created_at, updated_at) VALUES ($1, $2, $3, $4, 'conflict', $5, $6) ON CONFLICT (id) DO NOTHING`,
        [id, noteId, lost.title, lost.content, lost.edited_at, clock.now()]],
      ["INSERT INTO sync_outbox (tbl, row_id, version, base) VALUES ('note_versions', $1, 0, NULL) ON CONFLICT (tbl, row_id) DO NOTHING", [id]],
    ];
  }

  async function pullAll() {
    for (let more = true; more; ) {
      const page = await session!.api.pull((await readState())!.cursor);
      await apply(page);
      more = page.more;
    }
  }

  // 올리기 ----------------------------------------------------------------

  /** 올릴 것이 남아 있으면 true */
  async function pushSome(): Promise<boolean> {
    const { api, sealer, schema } = session!;
    const pending = await db.select<Pending>("SELECT * FROM sync_outbox ORDER BY version, tbl, row_id LIMIT $1", [PUSH_ROWS]);
    if (!pending.length) return false;
    const { cursor } = (await readState())!;
    const sent: (Pending & { row: string })[] = [];
    const records: { key: string; data: string }[] = [];
    let size = 0;
    const rows = new Map<string, Row>();
    for (const table of new Set(pending.map((p) => p.tbl))) {
      const ids = JSON.stringify(pending.filter((p) => p.tbl === table).map((p) => p.row_id));
      for (const row of await db.select<Row>(`SELECT ${schema[table].join(", ")} FROM ${table} WHERE id IN (SELECT value FROM json_each($1))`, [ids])) rows.set(`${table}:${row.id}`, row);
    }
    const extras = new Map((await db.select<{ key: string; data: string }>("SELECT tbl || ':' || row_id AS key, data FROM sync_extra")).map((e) => [e.key, e.data]));
    for (const change of pending) {
      const key = `${change.tbl}:${change.row_id}`;
      const row = rows.get(key);
      if (!row) {
        await db.execute("DELETE FROM sync_outbox WHERE tbl = $1 AND row_id = $2", [change.tbl, change.row_id]);
        continue;
      }
      if (size > PUSH_CHARS) break;
      // 다른 기기가 내용 없는 파일 정보를 먼저 받지 않도록 내용부터 올린다.
      if (change.tbl === "files" && !row.deleted) await uploadFile(change.row_id);
      const data = await sealer.sealRow(key, { ...(extras.has(key) && JSON.parse(extras.get(key)!)), ...row });
      size += data.length;
      records.push({ key, data });
      sent.push({ ...change, row: JSON.stringify(row) });
    }
    if (records.length) {
      const next = await api.push(cursor, records);
      // 위에서 확인한 뒤 올리기 전에 다른 기기가 서버의 파일을 지웠을 수 있다. 올린 뒤로는 지우지 못한다(deleteFile의 since).
      for (const { tbl, row_id, row } of sent) if (tbl === "files" && !(JSON.parse(row) as Row).deleted) await uploadFile(row_id);
      // 올리는 동안 또 고친 행은 남겨 두고, 방금 올린 것을 새 기준으로 삼는다.
      await db.batch([
        ...sent.flatMap(({ tbl, row_id, version, row }) => [
          ["DELETE FROM sync_outbox WHERE tbl = $1 AND row_id = $2 AND version = $3", [tbl, row_id, version]],
          ["UPDATE sync_outbox SET base = $1 WHERE tbl = $2 AND row_id = $3", [row, tbl, row_id]],
        ] satisfies Statement[]),
        ["UPDATE sync_state SET cursor = $1, clock = $2", [next.cursor, clock.last()]],
      ]);
    }
    return true;
  }

  async function uploadFile(id: string) {
    const { api, sealer } = session!;
    const bytes = await files.read(id);
    if (bytes && !(await api.hasFile(id))) await api.putFile(id, await sealer.sealFile(id, bytes));
  }

  let fetching = false;
  /** 오프라인에서도 보이도록 다른 기기가 올린 파일을 뒤에서 미리 받아 둔다. 실패한 것은 다음에 맞출 때 다시 받는다. */
  function downloadFiles(turn: number) {
    if (fetching) return;
    fetching = true;
    void (async () => {
      const have = new Set(await files.list());
      for (const { id } of await db.select<{ id: string }>("SELECT id FROM files WHERE deleted = 0")) {
        if (turn !== run) return;
        if (!have.has(id)) await downloadFile(id);
      }
    })()
      .catch((error) => console.warn("파일을 받지 못했습니다", error))
      .finally(() => (fetching = false));
  }
  const downloading = new Map<string, Promise<Uint8Array | undefined>>();
  function downloadFile(id: string) {
    const { api, sealer } = session!;
    let task = downloading.get(id);
    if (!task) {
      task = (async () => {
        try {
          const bytes = await sealer.openFile(id, await api.getFile(id));
          await files.write(id, bytes);
          return bytes;
        } catch (error) {
          // 올린 기기에도 내용이 없던 파일이다.
          if (error instanceof ServerError && error.status === 404) return undefined;
          throw error;
        } finally {
          downloading.delete(id);
        }
      })();
      downloading.set(id, task);
    }
    return task;
  }

  // 반복 ------------------------------------------------------------------

  /** 받고, 합치고, 올린다. 끝나면 서버와 같다. */
  async function syncOnce(turn: number) {
    await pullAll();
    while (turn === run) {
      try {
        if (!(await pushSome())) break;
      } catch (error) {
        // 그 사이 다른 기기가 올렸다.
        if (!(error instanceof ServerError && error.status === 409)) throw error;
        await pullAll();
      }
    }
  }

  /** 서버가 백업으로 되돌려졌거나 새로 만들어졌다. 양쪽을 처음부터 다시 합쳐, 서버가 잃은 것을 이 기기가 채운다. */
  async function rejoin() {
    await db.batch([...enqueueAll(Object.keys(session!.schema)), ["UPDATE sync_state SET cursor = '0'"]]);
  }

  async function loop(turn: number) {
    let matched = false;
    while (turn === run) {
      const waiting = (idle = new AbortController());
      try {
        if (!matched) {
          clock.match((await session!.api.info()).now);
          matched = true;
        }
        await syncOnce(turn);
        if (turn !== run) return;
        retry = 0;
        const at = Date.now();
        await db.batch([["UPDATE sync_state SET synced_at = $1", [at]]]);
        setStatus({ phase: "synced", syncedAt: at, error: null });
        downloadFiles(turn);
        const page = await session!.api.pull((await readState())!.cursor, WAIT_SECONDS, waiting.signal);
        if (turn !== run) return;
        await apply(page);
      } catch (error) {
        if (turn !== run) return;
        if (waiting.signal.aborted) continue;
        if (error instanceof ServerError && error.status === 410) {
          await rejoin();
          continue;
        }
        if (error instanceof ServerError && error.status === 401) {
          setStatus({ phase: "revoked", error: error.message });
          return;
        }
        console.warn("동기화 실패", error);
        setStatus(error instanceof Unreachable ? { phase: "offline", error: null } : { phase: "error", error: error instanceof Error ? error.message : String(error) });
        await sleep(RETRY[Math.min(retry++, RETRY.length - 1)], (idle = new AbortController()).signal);
      }
    }
  }

  let running: Promise<void> = Promise.resolve();
  /** 연결한 적이 있으면 맞추기 시작한다. */
  async function start() {
    const state = await readState();
    if (!state) return setStatus({ phase: "local", server: null, syncedAt: null, error: null });
    await open(state);
    retry = 0;
    const turn = ++run;
    running = loop(turn).catch((error) => {
      console.error(error);
      if (turn === run) setStatus({ phase: "error", error: String(error) });
    });
  }

  const active = () => {
    if (!session) throw new Error("서버에 연결되어 있지 않습니다.");
    return session;
  };

  return {
    start,
    status: () => status,
    subscribe(listener: () => void) {
      statusListeners.add(listener);
      return () => void statusListeners.delete(listener);
    },
    /** 다른 기기의 변경을 이 기기에 적은 뒤마다 불린다. */
    onRemoteChange(listener: (changes: RemoteChanges) => void) {
      remoteListeners.add(listener);
      return () => void remoteListeners.delete(listener);
    },

    /** 저장소가 무엇이든 쓴 뒤에 부른다. 쓰기가 잠잠해지면 올린다. */
    localChange() {
      if (!session) return;
      clearTimeout(timer);
      firstChange ||= Date.now();
      timer = setTimeout(() => {
        firstChange = 0;
        wake();
      }, Math.max(0, Math.min(DELAY, firstChange + MAX_DELAY - Date.now())));
    },
    /** 기다리던 것을 멈추고 바로 맞춘다. */
    syncNow: wake,
    /** 창을 닫기 전에 부른다. 서버에 닿을 때만 잠깐 기다린다. */
    async flush(limit = 3000) {
      const reachable = () => status.phase === "synced" || status.phase === "syncing";
      const end = Date.now() + limit;
      const left = async () => (await db.select("SELECT 1 FROM sync_outbox LIMIT 1")).length > 0;
      while (reachable() && Date.now() < end && (await left())) {
        wake();
        await sleep(100);
      }
    },

    /** 안 쓰는 파일을 정리해도 되는 때인지. 서버에 연결했는데 아직 맞지 않았으면 undefined */
    async cleanup(): Promise<{ server?: CleanupServer } | undefined> {
      if (status.phase === "local") return {};
      if (status.phase !== "synced") return undefined;
      const { api } = active();
      const { cursor } = (await readState())!;
      const allSeenAt = Math.min(...(await api.devices()).map((d) => d.lastSeenAt));
      return { server: { allSeenAt, deleteFile: async (id) => void (await api.deleteFile(id, cursor)) } };
    },

    /** 주소를 확인한다. ready가 false면 처음 설정하는 서버다. */
    async check(address: string): Promise<{ server: string; info: ServerInfo }> {
      const server = serverUrl(address);
      return { server, info: await connectTo(server).info() };
    },
    /** 새 서버를 설정하고 이 기기의 내용을 올린다. */
    async setup(server: string, setupCode: string, password: string, deviceName: string) {
      const secret = toBase64(randomBytes(32));
      await adopt(server, await connectTo(server).setup({ ...(await lockSecret(password, secret)), setupCode, deviceName }), secret);
    },
    /** 이미 쓰고 있는 서버에 이 기기를 더하고 양쪽 내용을 합친다. */
    async login(server: string, password: string, deviceName: string) {
      const api = connectTo(server);
      const info = await api.info();
      const { authKey, unwrap } = await unlockSecret(password, info.salt!, info.iterations!);
      const device = await api.login({ authKey, deviceName });
      await adopt(server, device, await unwrap(device.wrappedKey));
    },
    /** 이 기기에는 내용을 그대로 두고 서버와의 연결만 끊는다. */
    async disconnect() {
      const old = session;
      await close();
      if (old) await old.api.removeDevice(old.deviceId).catch(() => {}); // 서버가 꺼져 있어도 끊을 수 있어야 한다.
      await db.batch([...dropTriggers(), ["DELETE FROM sync_state"], ["DELETE FROM sync_outbox"], ["DELETE FROM sync_extra"]]);
      await start();
    },
    /** 백업을 되살리는 것처럼 많은 행을 한 번에 바꾸는 동안 맞추기를 쉰다. 끝나면 바뀐 것을 올린다. */
    async hold<T>(task: () => Promise<T>): Promise<T> {
      await close();
      try {
        return await task();
      } finally {
        await start();
      }
    },
    devices: () => active().api.devices(),
    removeDevice: async (id: string) => void (await active().api.removeDevice(id)),
    changePassword: async (password: string) => void (await active().api.setPassword(await lockSecret(password, (await readState())!.secret))),

    /** 이 기기에 없는 파일을 서버에서 받는다. 연결하지 않았거나 서버에도 없으면 undefined */
    fetchFile: async (id: string) => (session ? downloadFile(id) : undefined),
  };
}
export type Sync = ReturnType<typeof createSync>;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(timer), resolve()));
  });
