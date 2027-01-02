/** 진짜 서버를 띄워 여러 기기를 흉내 낸다. `pnpm test:sync`로 돌린다. */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { createBackups } from "../backup";
import { concat, readBlob } from "../backup/stream";
import { notifyWrites } from "../db";
import { createEventsRepository } from "../events";
import { cleanFiles } from "../fileCleanup";
import { createFilesRepository } from "../files";
import { createLedgerRepository } from "../ledger";
import { createNotesRepository } from "../notes";
import { createProjectsRepository } from "../projects";
import { createSpacesRepository, DEFAULT_SPACE } from "../spaces";
import { openTestDb } from "../testDb";
import { createApi } from "./api";
import { createClock } from "./clock";
import { createSealer } from "./crypto";
import { createSync } from "./engine";
import { SYNCED } from "./tables";

const DLL = "server/bin/Release/net10.0/SyncServer.dll";
const PASSWORD = "아주 긴 동기화 암호";
const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const clean of cleanups.splice(0).reverse()) await clean();
});

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });

async function startServer() {
  const dir = mkdtempSync(join(tmpdir(), "sync-"));
  const port = await freePort();
  const env = { ...process.env, DATA_DIR: dir, PORT: String(port) };
  let child: ChildProcess | undefined;
  let log = "";
  const server = {
    dir,
    url: `http://127.0.0.1:${port}`,
    code: () => /설정 코드: (\w+)/.exec(log)![1],
    async start() {
      log = "";
      const started = (child = spawn("dotnet", [DLL], { env }));
      started.stdout.on("data", (text) => (log += text));
      started.stderr.on("data", (text) => (log += text));
      await vi.waitFor(() => fetch(`${server.url}/api/info`), { timeout: 15_000, interval: 50 });
    },
    async stop() {
      const stopping = child;
      child = undefined;
      if (stopping) await new Promise((done) => (stopping.once("exit", done), stopping.kill("SIGKILL")));
    },
    run: (...args: string[]) => spawnSync("dotnet", [DLL, ...args], { env, encoding: "utf8" }),
  };
  cleanups.push(async () => {
    await server.stop();
    rmSync(dir, { recursive: true });
  });
  await server.start();
  return server;
}
type Server = Awaited<ReturnType<typeof startServer>>;

async function device(skew = 0) {
  const raw = await openTestDb();
  const store = new Map<string, Uint8Array>();
  const files = { write: async (id: string, b: Uint8Array) => void store.set(id, b), read: async (id: string) => store.get(id), remove: async (id: string) => void store.delete(id), list: async () => [...store.keys()] };
  const clock = createClock(() => Date.now() + skew);
  let online = true;
  const sync = createSync({
    db: raw, files, clock,
    connectTo: (server, token) =>
      createApi(server, token, (input, init) => {
        const sending = online ? fetch(input, init) : Promise.reject(new TypeError("오프라인"));
        if (init?.signal?.aborted) return sending;
        return Promise.race([sending, new Promise<never>((_, reject) => cuts.add(() => reject(new TypeError("끊김"))))]);
      }),
  });
  const cuts = new Set<() => void>();
  const db = notifyWrites(raw, sync.localChange);
  cleanups.push(() => (setOnline(false), sync.disconnect()));
  const setOnline = (on: boolean) => {
    online = on;
    if (!on) cuts.forEach((cut) => cut());
    cuts.clear();
    sync.syncNow();
  };
  return {
    sync, store, db, setOnline,
    backups: createBackups({ db: raw, files, readFile: async (id) => (await files.read(id)) ?? sync.fetchFile(id), clock, sync }),
    notes: createNotesRepository(db, DEFAULT_SPACE, clock.now),
    events: createEventsRepository(db, DEFAULT_SPACE, clock.now),
    projects: createProjectsRepository(db, DEFAULT_SPACE, clock.now),
    spaces: createSpacesRepository(db, clock.now),
    ledger: createLedgerRepository(db, clock.now),
    files: createFilesRepository(db, files, clock.now),
    setup: (server: Server) => sync.setup(server.url, server.code(), PASSWORD, "첫 기기"),
    login: (server: Server) => sync.login(server.url, PASSWORD, "다른 기기"),
    /** 안 쓰는 파일 정리. 아직 맞추는 중이면 끝나기를 기다린다. */
    clean: async () => {
      const state = await vi.waitFor(async () => (await sync.cleanup()) ?? Promise.reject(new Error("맞추는 중")));
      await cleanFiles({ db, store: files, now: clock.now, server: state.server });
    },
    pending: async () => (await db.select("SELECT 1 FROM sync_outbox")).length,
    /** 동기화하는 모든 표의 내용 */
    async dump() {
      const all: Record<string, unknown[]> = {};
      for (const table of Object.keys(SYNCED)) all[table] = await db.select(`SELECT * FROM ${table} ORDER BY id`);
      return all;
    },
  };
}
type Device = Awaited<ReturnType<typeof device>>;

/** 모두 올리고 받아서 같아질 때까지 기다린다. */
async function settle(...devices: Device[]) {
  await vi.waitFor(
    async () => {
      devices.forEach((d) => d.sync.syncNow());
      await new Promise((done) => setTimeout(done, 60));
      for (const d of devices) expect([d.sync.status().error, d.sync.status().phase, await d.pending()]).toEqual([null, "synced", 0]);
      const [first, ...rest] = await Promise.all(devices.map((d) => d.dump()));
      for (const other of rest) expect(other).toEqual(first);
    },
    { timeout: 15_000, interval: 20 },
  );
}

const body = (text: string) => JSON.stringify([{ type: "paragraph", content: [{ type: "text", text }] }]);
const LONG = 60_000;

test("로컬에서 쓰다가 서버에 연결하면 다른 기기와 모든 내용이 같아지고, 서버에는 암호문만 남는다", async () => {
  const [a, b] = [await device(), await device()];
  const note = await a.notes.create({ title: "비밀회의록", content: body("연봉협상내용") });
  const company = await a.spaces.create("회사공간", "green");
  const [calendar] = await a.events.calendars();
  await a.events.saveCalendar({ id: calendar.id, name: "이름바꾼캘린더", color: "red" });
  await a.events.create({ calendarId: calendar.id, title: "치과예약", location: "", memo: "", recurrence: null, reminders: [], allDay: true, startDate: "2027-01-05", endDate: "2027-01-05" });
  const project = await a.projects.create("신제품출시", "blue");
  await a.projects.linkNote(project, null, note.id);
  const image = await a.files.add(new File([new Uint8Array([1, 2, 3])], "사진.png", { type: "image/png" }));
  // b도 연결 전에 따로 쓰고 있었다.
  await b.events.calendars();
  const mine = await b.notes.create({ title: "노트북메모" });

  const server = await startServer();
  await a.setup(server);
  await settle(a);
  await b.login(server);
  await settle(a, b);

  expect((await b.notes.get(note.id))?.title).toBe("비밀회의록");
  expect((await b.notes.search("연봉")).map((h) => h.id)).toEqual([note.id]);
  expect((await a.notes.get(mine.id))?.title).toBe("노트북메모");
  expect((await b.spaces.list()).map((s) => s.id)).toContain(company);
  // 새 기기의 기본 캘린더가 고쳐 둔 이름을 덮지 않는다.
  expect((await b.events.calendars()).find((c) => c.id === calendar.id)?.name).toBe("이름바꾼캘린더");
  await vi.waitFor(() => expect(b.store.get(image.split(":")[1])).toEqual(new Uint8Array([1, 2, 3])));

  // 켜 둔 동안에는 기다리던 기기에 바로 온다.
  await a.notes.save(note.id, "비밀회의록", body("바로 온 내용"));
  await vi.waitFor(async () => expect((await b.notes.get(note.id))?.content).toBe(body("바로 온 내용")), { timeout: 4000 });

  const stored = readdirSync(server.dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name)));
  expect(stored.length).toBeGreaterThan(1);
  for (const word of ["비밀회의록", "연봉협상내용", "치과예약", "신제품출시", "사진.png", PASSWORD]) {
    for (const file of stored) expect(file.includes(Buffer.from(word)), word).toBe(false);
  }
}, LONG);

test("오프라인에서 함께 고치면 합치고, 같은 글이면 밀린 쪽을 이전 버전으로 남긴다", async () => {
  const server = await startServer();
  // b의 시계는 한 시간 빠르다. 그래도 늘 이기지 않는다.
  const [a, b] = [await device(), await device(3_600_000)];
  await a.setup(server);
  const note = await a.notes.create({ title: "회의", content: body("처음") });
  const rule = { id: crypto.randomUUID(), type: "expense", amount: 1000, accountId: null, toAccountId: null, categoryId: null, payee: "구독", memo: "", freq: "month", every: 1, startDate: "2027-01-01", endDate: null, postedThrough: null, active: true, variesFrom: null } as const;
  await a.ledger.save("recurring", rule);
  await b.login(server);
  await settle(a, b);

  a.setOnline(false);
  b.setOnline(false);
  await b.notes.save(note.id, "회의", body("노트북에서 고침"));
  await new Promise((done) => setTimeout(done, 5));
  await a.notes.save(note.id, "회의", body("데스크톱에서 나중에 고침"));
  await a.ledger.save("recurring", { ...rule, amount: 2000 });
  await b.ledger.save("recurring", { ...rule, postedThrough: "2027-02-01" });
  await b.notes.setFavorite(note.id, true);
  b.setOnline(true);
  await settle(b);
  a.setOnline(true);
  await settle(a, b);

  for (const d of [a, b]) {
    const merged = await d.notes.get(note.id);
    expect(merged).toMatchObject({ content: body("데스크톱에서 나중에 고침") });
    expect(merged?.favoriteKey).not.toBeNull();
    const versions = await d.notes.versions(note.id);
    expect(versions.map((v) => v.reason)).toEqual(["conflict"]);
    expect((await d.notes.versionContent(versions[0].id))?.content).toBe(body("노트북에서 고침"));
    expect((await d.ledger.load()).recurring[0]).toMatchObject({ amount: 2000, postedThrough: "2027-02-01" });
  }
}, LONG);

test("다른 기기에서 지운 자동 내역을 되살리지 않는다", async () => {
  const server = await startServer();
  const [a, b] = [await device(), await device()];
  await a.setup(server);
  await b.login(server);
  await settle(a, b);
  const tx = { id: crypto.randomUUID(), type: "expense", date: "2027-01-01", amount: 1, accountId: null, toAccountId: null, categoryId: null, payee: "", memo: "", tags: [], installments: 1, installmentsPaid: null, excluded: false, recurringId: null, statement: null, confirmed: false, createdAt: 1 } as const;
  b.setOnline(false);
  await a.ledger.insertIfAbsent("transactions", { ...tx, tags: [] });
  await a.ledger.remove("transactions", tx.id);
  await settle(a);
  await b.ledger.insertIfAbsent("transactions", { ...tx, tags: [] });
  b.setOnline(true);
  await settle(a, b);
  expect((await b.ledger.load()).transactions).toEqual([]);
}, LONG);

test("백업으로 되돌린 서버를 기기들이 다시 채운다", async () => {
  const server = await startServer();
  const [a, b] = [await device(), await device()];
  await a.setup(server);
  const old = await a.notes.create({ title: "백업 전" });
  await settle(a);
  await server.stop();
  await server.start(); // 켤 때 오늘의 사본을 만든다
  const backup = await vi.waitFor(() => {
    const [name] = readdirSync(join(server.dir, "backup")).filter((f) => f.endsWith(".db"));
    expect(name).toBeTruthy();
    return name;
  });
  await b.login(server);
  await a.notes.create({ title: "백업 뒤" });
  await a.notes.update(old.id, { title: "백업 뒤에 바꿈" });
  await settle(a, b);

  await server.stop();
  expect(server.run("restore", "없는파일.db").status).toBe(1);
  expect(server.run("restore", backup).stdout).toContain("되돌렸습니다");
  await server.start();
  // b는 백업 뒤에 연결해서 서버가 모른다. a가 잃은 것을 채운다.
  await vi.waitFor(() => expect(b.sync.status().phase).toBe("revoked"), { timeout: 15_000 });
  await settle(a);
  const c = await device();
  await c.login(server);
  await settle(a, c);
  expect((await c.notes.list()).map((n) => n.title).sort()).toEqual(["백업 뒤", "백업 뒤에 바꿈"]);
}, LONG);

test("데이터 폴더만 옮겨 다른 컴퓨터에서 이어서 쓴다", async () => {
  const server = await startServer();
  const a = await device();
  await a.setup(server);
  await a.notes.create({ title: "이사" });
  await settle(a);
  await server.stop();
  const moved = await startServer();
  await moved.stop();
  rmSync(moved.dir, { recursive: true });
  cpSync(server.dir, moved.dir, { recursive: true });
  await moved.start();
  const b = await device();
  await b.login(moved);
  await settle(b);
  expect((await b.notes.list()).map((n) => n.title)).toEqual(["이사"]);
}, LONG);

test("암호와 기기 연결", async () => {
  const server = await startServer();
  const [a, b] = [await device(), await device()];
  await expect(a.sync.setup(server.url, "WRONGCODE234", PASSWORD, "a")).rejects.toThrow("맞지 않습니다");
  await a.setup(server);
  await expect(b.sync.setup(server.url, "WRONGCODE234", PASSWORD, "b")).rejects.toThrow("맞지 않습니다");
  await expect(b.sync.login(server.url, "틀린 암호입니다요", "b")).rejects.toThrow("맞지 않습니다");
  await a.sync.changePassword("새로 정한 긴 암호");
  await expect(b.login(server)).rejects.toThrow("맞지 않습니다");
  await b.sync.login(server.url, "새로 정한 긴 암호", "노트북");
  await settle(a, b);

  const devices = await a.sync.devices();
  expect(devices.map((d) => [d.name, d.current])).toEqual([["첫 기기", true], ["노트북", false]]);
  await a.sync.removeDevice(devices[1].id);
  const kept = await b.notes.create({ title: "끊긴 뒤에 씀" });
  b.sync.syncNow();
  await vi.waitFor(() => expect(b.sync.status().phase).toBe("revoked"));
  await b.sync.login(server.url, "새로 정한 긴 암호", "노트북");
  await settle(a, b);
  expect(await a.notes.get(kept.id)).toBeDefined();

  await b.sync.disconnect();
  expect(b.sync.status().phase).toBe("local");
  expect(await b.notes.get(kept.id)).toBeDefined();
  expect(await a.sync.devices()).toHaveLength(1);
}, LONG);

test("모르는 곳에서 오는 요청을 막는다", async () => {
  const server = await startServer();
  const post = (path: string, size: number, from?: string) =>
    fetch(`${server.url}/api/${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(from && { "X-Forwarded-For": from }) }, body: JSON.stringify({ authKey: "x".repeat(size), deviceName: "a" }) }).then((r) => r.status);
  // 큰 본문은 읽지 않고 거절한다.
  expect(await post("changes", 100_000)).toBe(401);
  expect(await post("login", 100_000, "9.9.9.9")).toBe(413);
  // 한 곳에서 계속 시도하면 막히지만, 앞쪽 주소를 꾸며도 소용없고 다른 곳은 그대로 된다.
  const tries = [];
  for (let i = 0; i < 11; i++) tries.push(await post("login", 40, `${i}.1.1.1, 1.2.3.4`));
  expect(tries).toEqual([...Array(10).fill(403), 429]);
  expect(await post("login", 40, "5.6.7.8")).toBe(403);
  // 여러 곳에서 나눠 시도해도 전체 수를 넘지 못한다.
  const spread = [];
  for (let i = 0; i < 30; i++) spread.push(await post("login", 40, `7.7.7.${i}`));
  expect(spread).toContain(429);
}, LONG);

test("작업의 사진이 내용까지 다른 기기에 간다. 두 기기에서 따로 넣어도 모두 남는다", async () => {
  const server = await startServer();
  const [a, b] = [await device(), await device()];
  await a.setup(server);
  await b.login(server);
  const project = await a.projects.create("이사", "blue");
  const photo = (d: Device, n: number) => d.files.add(new File([new Uint8Array([n])], `${n}.png`, { type: "image/png" }));
  await a.projects.addImages(project, "item", [await photo(a, 1)]);
  await settle(a, b);
  a.setOnline(false);
  b.setOnline(false);
  await a.projects.addImages(project, "item", [await photo(a, 2)]);
  await b.projects.addImages(project, "item", [await photo(b, 3)]);
  await b.projects.addUpdate(project, "item", "현장", [await photo(b, 4)]);
  a.setOnline(true);
  b.setOnline(true);
  await settle(a, b);
  for (const d of [a, b]) {
    const shown = [...(await d.projects.images("item")), ...(await d.projects.updates("item"))[0].images];
    await vi.waitFor(() => expect(shown.map((i) => d.store.get(i.file.split(":")[1])?.[0]).sort()).toEqual([1, 2, 3, 4]));
  }
}, LONG);

const DAY = 86_400_000;
/** 파일 행에 적힌 시각을 days만큼 앞당겨, 그만큼 지난 것처럼 만든다. */
const age = (d: Device, days: number) => d.db.execute("UPDATE files SET unused_since = max(1, unused_since - $1), updated_at = updated_at + 1 WHERE unused_since > 0", [days * DAY]);
const agedMark = (d: Device) => d.db.execute("UPDATE files SET updated_at = updated_at - $1 WHERE deleted = 1", [2 * DAY]);

test("안 쓰는 사진을 서버와 모든 기기에서 지운다. 꺼져 있던 기기가 쓰고 있었으면 내용까지 되살린다", async () => {
  const server = await startServer();
  const [a, b] = [await device(), await device()];
  await a.setup(server);
  await b.login(server);
  const photo = async (n: number) => (await a.files.add(new File([new Uint8Array([n])], `${n}.png`, { type: "image/png" }))).split(":")[1];
  const [lost, used] = [await photo(1), await photo(2)];
  const picture = (...ids: string[]) => JSON.stringify(ids.map((id) => ({ type: "image", props: { url: `superapp-file:${id}` } })));
  const note = await a.notes.create({ content: picture(lost, used) });
  await settle(a, b);
  await vi.waitFor(() => expect(b.store.size).toBe(2));
  await a.clean();
  await a.notes.save(note.id, "", picture(used));
  await a.clean();
  await age(a, 40);
  await settle(a, b);
  await a.clean();
  await settle(a, b);
  const onServer = () => readdirSync(join(server.dir, "files"), { recursive: true }).map(String).filter((f) => f.includes("-")).map((f) => f.slice(3)).sort();
  const marked = async (d: Device) => (await d.db.select<{ id: string }>("SELECT id FROM files WHERE deleted = 1")).map((r) => r.id);
  expect(await marked(b)).toEqual([lost]);
  await b.clean();
  expect(onServer()).toHaveLength(2); // 표시만 하고 하루 동안은 내용을 둔다
  for (const d of [a, b]) {
    await agedMark(d);
    await d.clean();
    expect([...d.store.keys()]).toEqual([used]);
  }
  expect(onServer()).toEqual([used]);

  // b가 연결을 끊고 혼자 쓰는 동안 a에서는 그 사진을 지웠다.
  await b.sync.disconnect();
  const copy = await b.notes.create({ title: "b에만 있는 메모", content: picture(used) });
  await a.notes.save(note.id, "", "[]");
  await a.clean();
  await age(a, 40);
  await settle(a);
  await a.clean();
  await settle(a);
  await agedMark(a);
  await a.clean();
  expect(onServer()).toEqual([]);
  await b.login(server);
  await settle(a, b);
  await b.clean();
  await settle(a, b);
  expect(await marked(a)).toEqual([lost]);
  expect(onServer()).toEqual([used]);
  await vi.waitFor(() => expect(a.store.get(used)).toEqual(new Uint8Array([2])));
  expect(await a.notes.get(copy.id)).toBeDefined();

  // 서버에 새 변경이 있으면 지우지 않는다.
  const api = createApi(server.url, (await a.db.select<{ token: string }>("SELECT token FROM sync_state"))[0].token, fetch);
  await expect(api.deleteFile(used, "0")).rejects.toMatchObject({ status: 409 });
  expect(onServer()).toEqual([used]);
}, LONG);

test("모르는 표를 쓰는 새 버전 앱이 있으면 파일을 지우지 않는다", async () => {
  const server = await startServer();
  const a = await device();
  await a.setup(server);
  const id = (await a.files.add(new File([new Uint8Array([1])], "a.png", { type: "image/png" }))).split(":")[1];
  await age(a, 40);
  await settle(a);
  const [state] = await a.db.select<{ token: string; secret: string; cursor: string }>("SELECT * FROM sync_state");
  const sealer = await createSealer(state.secret);
  await createApi(server.url, state.token, fetch).push(state.cursor, [{ key: "whiteboards:x", data: await sealer.sealRow("whiteboards:x", { id: "x", updated_at: 1, deleted: 0 }) }]);
  await vi.waitFor(async () => expect(await a.db.select("SELECT tbl FROM sync_extra")).toEqual([{ tbl: "whiteboards" }]));
  await a.clean();
  expect(await a.db.select("SELECT deleted FROM files WHERE id = $1", [id])).toEqual([{ deleted: 0 }]);
}, LONG);

test("이전 버전 앱이 모르는 표와 열을 잃어버리지 않는다", async () => {
  const server = await startServer();
  const [a, old] = [await device(), await device()];
  await a.db.execute("ALTER TABLE notes ADD COLUMN mood TEXT NOT NULL DEFAULT ''"); // 새 버전에서 더한 열
  await a.setup(server);
  const note = await a.notes.create({ title: "기분" });
  await a.db.execute("UPDATE notes SET mood = '좋음', updated_at = updated_at + 1 WHERE id = $1", [note.id]);
  await old.login(server);
  const same = async () => {
    await settle(a);
    await settle(old);
    expect((await old.notes.get(note.id))?.title).toBe((await a.notes.get(note.id))?.title);
  };
  await vi.waitFor(same, { timeout: 15_000 });
  await old.notes.update(note.id, { title: "예전 앱에서 고침" });
  await vi.waitFor(async () => {
    await same();
    expect(await a.db.select("SELECT title, mood FROM notes WHERE id = $1", [note.id])).toEqual([{ title: "예전 앱에서 고침", mood: "좋음" }]);
  }, { timeout: 15_000 });

  // 예전 앱을 업데이트하면 지나친 열을 다시 받는다.
  await old.db.execute("ALTER TABLE notes ADD COLUMN mood TEXT NOT NULL DEFAULT ''");
  await old.sync.start();
  await settle(a, old);
}, LONG);

test("세 기기가 켜졌다 꺼졌다 하며 마구 고쳐도 결국 모두 같아진다", async () => {
  const seed = Number(process.env.SEED) || Date.now() % 1e9;
  console.log("SEED", seed);
  let state = seed;
  const random = (n: number) => ((state = (state * 48271) % 2147483647), state % n);
  const server = await startServer();
  const devices = [await device(), await device(-5000), await device(9000)];
  await devices[0].setup(server);
  await devices[1].login(server);
  await devices[2].login(server);
  const actions = [
    (d: Device) => d.notes.create({ title: `메모 ${random(100)}` }),
    async (d: Device) => pick(await d.notes.list(), (n) => d.notes.save(n.id, `제목 ${random(100)}`, body(String(random(1000))))),
    async (d: Device) => pick(await d.notes.list(), (n) => d.notes.update(n.id, { icon: String(random(9)) })),
    async (d: Device) => pick(await d.notes.list(), (n) => pick2(d, n.id)),
    async (d: Device) => pick(await d.notes.list(), (n) => d.notes.remove(n.id)),
    (d: Device) => d.projects.create(`프로젝트 ${random(100)}`, "blue"),
    async (d: Device) => pick(await d.projects.list(), (p) => d.projects.update(p.id, { name: `이름 ${random(100)}` })),
    async (d: Device) => pick(await d.projects.list(), (p) => d.projects.setValue(p.id, "item", "column", String(random(100)))),
  ];
  const pick = async <T,>(list: T[], act: (item: T) => unknown) => list.length && act(list[random(list.length)]);
  const pick2 = async (d: Device, id: string) => pick(await d.notes.list(), (to) => d.notes.move(id, to.id).catch(() => {}));
  for (let i = 0; i < 400; i++) {
    const d = devices[random(3)];
    await actions[random(actions.length)](d);
    if (random(8) === 0) devices[random(3)].setOnline(random(2) === 0);
    if (random(5) === 0) await new Promise((done) => setTimeout(done, random(30)));
  }
  devices.forEach((d) => d.setOnline(true));
  await settle(...devices);
  const c = await device();
  await c.login(server);
  await settle(...devices, c);
}, LONG);

async function backupOf(d: Device) {
  const parts: Uint8Array[] = [];
  await d.backups.create({ write: async (b) => void parts.push(b.slice()), finish: async () => {}, cancel: async () => {} }, {});
  return async (to: Device, mode: "fill" | "revert") => (await (await to.backups.open(readBlob(new Blob([concat(parts)])))).read()).restore(mode);
}
const noteTitles = async (d: Device) => (await d.notes.list()).map((n) => n.title).sort();

test("연결된 기기에서 백업을 되살리면 다른 기기도 같아진다", async () => {
  const server = await startServer();
  const [a, b] = [await device(), await device()];
  await a.setup(server);
  const gone = await a.notes.create({ title: "지울 메모" });
  const edited = await a.notes.create({ title: "처음 제목" });
  const url = await a.files.add(new File([new Uint8Array([1, 2, 3])], "a.png"));
  await a.notes.create({ title: "사진", content: JSON.stringify([{ type: "image", props: { url } }]) });
  const restore = await backupOf(a);
  await b.login(server);
  await vi.waitFor(async () => expect(await noteTitles(b)).toEqual(["사진", "지울 메모", "처음 제목"]), 10_000);

  await b.notes.remove(gone.id);
  await b.notes.update(edited.id, { title: "고친 제목" });
  await b.notes.create({ title: "새 메모" });
  await vi.waitFor(async () => expect(await noteTitles(a)).toEqual(["고친 제목", "사진", "새 메모"]), 10_000);

  await restore(a, "fill");
  await vi.waitFor(async () => expect(await noteTitles(b)).toEqual(["고친 제목", "사진", "새 메모", "지울 메모"]), 10_000);
  await restore(a, "revert");
  await vi.waitFor(async () => expect(await noteTitles(b)).toEqual(["사진", "지울 메모", "처음 제목"]), 10_000);
  await vi.waitFor(async () => expect([await a.pending(), await b.pending()]).toEqual([0, 0]), 10_000);
  expect(await b.dump()).toEqual(await a.dump());
});

test("오래된 백업을 되살린 기기를 서버에 연결해도 서버의 더 새로운 내용을 덮지 않는다", async () => {
  const server = await startServer();
  const [a, c] = [await device(), await device()];
  await a.setup(server);
  const edited = await a.notes.create({ title: "예전 제목" });
  const gone = await a.notes.create({ title: "지운 메모" });
  const restore = await backupOf(a);
  await a.notes.update(edited.id, { title: "새 제목" });
  await a.notes.remove(gone.id);
  await vi.waitFor(async () => expect(await a.pending()).toBe(0), 10_000);

  await restore(c, "fill");
  expect(await noteTitles(c)).toEqual(["예전 제목", "지운 메모"]);
  await c.login(server);
  await vi.waitFor(async () => expect(await noteTitles(c)).toEqual(["새 제목"]), 10_000);
  expect(await noteTitles(a)).toEqual(["새 제목"]);
});
