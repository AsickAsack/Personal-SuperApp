import type { SqlDb } from "./db";
import { FILE_SCHEME, type ByteStore } from "./files";
import { readSchema } from "./sync/tables";

const DAY = 24 * 60 * 60 * 1000;
/** 쓰는 곳이 없어진 뒤 이만큼 지나면 지운다. */
export const KEEP_UNUSED = 30 * DAY;

/** 서버와 맞춘 상태에서만 얻을 수 있다. */
export interface CleanupServer {
  /** 연결된 기기가 모두 이 시각 뒤에 서버에 다녀갔다. */
  allSeenAt: number;
  /** 마지막으로 맞춘 뒤 서버에 새 변경이 없을 때만 지운다. */
  deleteFile(id: string): Promise<void>;
}

/**
 * 지우지 않았지만 상위가 지워져 다시 볼 수 없는 행. 여기 적지 않은 표는 deleted = 0이면 모두 쓰는 것으로 본다.
 * 휴지통의 메모, 잠긴 그룹, 지운 공간, 이전 버전은 모두 되살릴 수 있으므로 쓰는 것이다.
 */
const GONE: Record<string, string> = {
  food_photos: `EXISTS (SELECT 1 FROM food_visits v LEFT JOIN food_places p ON p.id = v.place_id
    WHERE v.id = t.visit_id AND (v.deleted = 1 OR p.deleted = 1))`,
  note_versions: "EXISTS (SELECT 1 FROM notes n WHERE n.id = t.note_id AND n.deleted = 1)",
  project_images: `EXISTS (SELECT 1 FROM projects p WHERE p.id = t.project_id AND p.deleted = 1)
    OR EXISTS (SELECT 1 FROM project_updates u WHERE u.id = t.update_id AND u.deleted = 1)
    OR EXISTS (WITH RECURSIVE up(id, parent_id, group_id, deleted) AS (
      SELECT id, parent_id, group_id, deleted FROM project_items WHERE id = t.item_id
      UNION SELECT a.id, a.parent_id, a.group_id, a.deleted FROM up JOIN project_items a ON a.id = up.parent_id)
      SELECT 1 FROM up LEFT JOIN project_groups g ON g.id = up.group_id
      WHERE up.deleted = 1 OR (up.parent_id IS NULL AND g.deleted = 1))`,
  review_photos: "EXISTS (SELECT 1 FROM reviews r WHERE r.id = t.review_id AND r.deleted = 1)",
};

/** 파일 주소가 적힌 글을 모두 찾는 SELECT들. 새 표나 열이 생겨도 빠뜨리지 않도록 files를 뺀 모든 표의 모든 열을 본다. */
async function mentions(db: SqlDb, pattern: string) {
  const schema = await readSchema(db);
  const found = Object.entries(schema)
    .filter(([table]) => table !== "files")
    .map(([table, columns]) => {
      const texts = columns.filter((c) => !["id", "created_at", "updated_at", "deleted"].includes(c));
      const any = texts.map((c) => `instr(t.${c}, ${pattern}) > 0`).join(" OR ");
      return `SELECT ${texts.map((c) => `coalesce(t.${c}, '')`).join(" || ' ' || ")} AS text FROM ${table} t
        WHERE t.deleted = 0 AND (${any})${GONE[table] ? ` AND NOT (${GONE[table]})` : ""}`;
    });
  // 새 버전 앱이 보낸, 이 버전이 모르는 열에도 주소가 있을 수 있다.
  return [...found, `SELECT t.data AS text FROM sync_extra t WHERE instr(t.data, ${pattern}) > 0`];
}

async function usedFiles(db: SqlDb) {
  const used = new Set<string>();
  const address = new RegExp(`${FILE_SCHEME}([0-9a-f-]+)`, "gi");
  for (const sql of await mentions(db, "$1")) {
    for (const { text } of await db.select<{ text: string }>(sql, [FILE_SCHEME])) for (const [, id] of text.matchAll(address)) used.add(id.toLowerCase());
  }
  return used;
}

/**
 * 어디에서도 쓰지 않게 된 첨부 파일을 지운다. 확실하지 않으면 남긴다.
 * 1. 쓰는 곳이 있으면 0, 없어졌으면 그때의 시각을 unused_since에 적는다. 한 번도 쓰인 적을 모르는 파일(NULL)은 건드리지 않는다.
 * 2. 30일이 지나고 연결된 모든 기기가 그 뒤에 다녀갔으면 지운 표시를 한다. 오래 꺼져 있던 기기가 아직 올리지 않은 글에서 쓰고 있을 수 있어서다.
 * 3. 그 표시를 모든 기기가 받아 간 뒤에야 서버와 이 기기에서 내용을 지운다. 그 사이 쓰는 곳이 나타나면 어느 기기든 표시를 되돌린다.
 * 서버가 없으면 이 기기만 보면 된다. 나중에 연결할 서버의 파일까지 지우지 않도록 표시를 남기지 않고 행을 없앤다.
 */
export async function cleanFiles({ db, store, now, server }: { db: SqlDb; store: ByteStore; now: () => number; server?: CleanupServer }) {
  // 이 버전이 모르는 표를 쓰는 새 버전 앱이 함께 연결되어 있으면, 그 표에서 쓰는지 알 수 없다.
  const known = JSON.stringify(Object.keys(await readSchema(db)));
  if ((await db.select("SELECT 1 FROM sync_extra WHERE row_id = '' AND tbl NOT IN (SELECT value FROM json_each($1))", [known])).length) return;

  const used = await usedFiles(db);
  const files = await db.select<{ id: string; deleted: number; unusedSince: number | null; updatedAt: number }>(
    "SELECT id, deleted, unused_since AS unusedSince, updated_at AS updatedAt FROM files",
  );
  const at = now();
  /** 위에서 본 뒤에 쓰기 시작했을 수 있어, 지우기 직전에 파일마다 한 번 더 본다. */
  const unused = (await mentions(db, `'${FILE_SCHEME}' || files.id`)).map((sql) => `NOT EXISTS (${sql})`).join(" AND ");

  const stored = new Set(await store.list());
  for (const f of files.filter((f) => f.deleted && !used.has(f.id) && stored.has(f.id))) {
    if (server && !(f.updatedAt < at - DAY && server.allSeenAt > f.updatedAt)) continue;
    if (!(await db.select(`SELECT 1 FROM files WHERE id = $1 AND deleted = 1 AND ${unused}`, [f.id])).length) continue;
    try {
      await server?.deleteFile(f.id);
    } catch (error) {
      // 서버가 지우기를 모르는 예전 버전이거나, 그 사이 새 변경이 왔다. 이 기기의 내용도 남겨 두어 다음에 다시 한다.
      console.warn("서버의 파일을 지우지 못했습니다", error);
      break;
    }
    await store.remove(f.id);
  }

  const mark = async (rows: typeof files, set: string, params: unknown[] = []) => {
    if (!rows.length) return;
    await db.execute(`UPDATE files SET ${set}, updated_at = $1 WHERE id IN (SELECT value FROM json_each($2))`, [now(), JSON.stringify(rows.map((f) => f.id)), ...params]);
  };
  await mark(files.filter((f) => used.has(f.id) && (f.deleted || f.unusedSince !== 0)), "deleted = 0, unused_since = 0");
  await mark(files.filter((f) => !used.has(f.id) && !f.deleted && f.unusedSince === 0), "unused_since = $3", [at]);

  for (const f of files) {
    if (f.deleted || used.has(f.id) || !f.unusedSince || f.unusedSince > at - KEEP_UNUSED) continue;
    if (server) {
      if (server.allSeenAt > f.unusedSince + DAY) await db.execute(`UPDATE files SET deleted = 1, updated_at = $1 WHERE id = $2 AND ${unused}`, [now(), f.id]);
    } else {
      await db.execute(`DELETE FROM files WHERE id = $1 AND ${unused}`, [f.id]);
      if (!(await db.select("SELECT 1 FROM files WHERE id = $1", [f.id])).length) await store.remove(f.id);
    }
  }
}

const CHECK = 10 * 60 * 1000;
const EVERY = DAY / 2;
/** 앱이 켜져 있는 동안 하루에 두 번쯤 돌린다. 서버와 맞지 않은 때면 다음 기회로 미룬다. 돌려준 함수를 부르면 곧 다시 본다. */
export function scheduleCleanup(run: () => Promise<boolean>) {
  let due = Date.now();
  let running = false;
  const tick = async () => {
    if (running || Date.now() < due) return;
    running = true;
    try {
      if (await run()) due = Date.now() + EVERY;
    } catch (error) {
      // 지우지 못한 것은 다음에 다시 한다.
      console.warn("안 쓰는 파일을 정리하지 못했습니다", error);
      due = Date.now() + EVERY;
    } finally {
      running = false;
    }
  };
  let soon: ReturnType<typeof setTimeout>;
  const wake = () => {
    clearTimeout(soon);
    soon = setTimeout(() => ((due = 0), void tick()), 60_000);
  };
  wake();
  setInterval(() => void tick(), CHECK);
  return wake;
}
