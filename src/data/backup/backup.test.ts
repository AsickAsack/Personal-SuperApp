import { beforeEach, expect, test } from "vitest";
import type { SqlDb } from "../db";
import { createEventsRepository } from "../events";
import { createFilesRepository } from "../files";
import { createLedgerRepository } from "../ledger";
import { createNotesRepository } from "../notes";
import { createSpacesRepository, DEFAULT_SPACE } from "../spaces";
import { createClock } from "../sync/clock";
import { SYNCED } from "../sync/tables";
import { openTestDb } from "../testDb";
import { concat, readBlob } from "./stream";
import { createBackups, WrongPassword, type RestoreMode } from ".";

let time: number;
beforeEach(() => void (time = 1_800_000_000_000));

/** 메모리에 쓰는 백업 파일 */
function target() {
  const parts: Uint8Array[] = [];
  let done = false;
  return {
    writer: { write: async (b: Uint8Array) => void parts.push(b.slice()), finish: async () => void (done = true), cancel: async () => void parts.splice(0) },
    bytes: () => (expect(done).toBe(true), concat(parts)),
    empty: () => !done && !parts.length,
  };
}

async function device() {
  const db: SqlDb = await openTestDb();
  const store = new Map<string, Uint8Array>();
  const files = { write: async (id: string, b: Uint8Array) => void store.set(id, b), read: async (id: string) => store.get(id), remove: async (id: string) => void store.delete(id), list: async () => [...store.keys()] };
  const clock = createClock(() => ++time);
  const backups = createBackups({ db, files, readFile: files.read, clock, sync: { hold: (task) => task() } });
  return {
    db, store, backups,
    notes: createNotesRepository(db, DEFAULT_SPACE, clock.now),
    events: createEventsRepository(db, DEFAULT_SPACE, clock.now),
    ledger: createLedgerRepository(db, clock.now),
    spaces: createSpacesRepository(db, clock.now),
    files: createFilesRepository(db, files, clock.now),
    async save(password?: string, settings?: unknown) {
      const to = target();
      const result = await backups.create(to.writer, { password, settings });
      return { ...result, bytes: to.bytes() };
    },
    async load(bytes: Uint8Array, password?: string) {
      return (await backups.open(readBlob(new Blob([bytes as Uint8Array<ArrayBuffer>])))).read(password);
    },
    async restore(bytes: Uint8Array, mode: RestoreMode, password?: string) {
      await (await this.load(bytes, password)).restore(mode);
    },
    async dump() {
      const all: Record<string, unknown[]> = {};
      for (const table of Object.keys(SYNCED)) all[table] = await db.select(`SELECT * FROM ${table} WHERE deleted = 0 ORDER BY id`);
      return all;
    },
    titles: async () => (await createNotesRepository(db, DEFAULT_SPACE).list()).map((n) => n.title).sort(),
  };
}
type Device = Awaited<ReturnType<typeof device>>;

const body = (text: string) => JSON.stringify([{ type: "paragraph", content: [{ type: "text", text }] }]);
const photo = (d: Device, byte = 7) => d.files.add(new File([new Uint8Array([byte, 8, 9])], "a.png", { type: "image/png" }));
const tx = (id: string, more = {}) => ({
  id, type: "expense" as const, date: "2027-01-01", amount: 12000, accountId: null, toAccountId: null, categoryId: null, payee: "가게", memo: "", tags: [],
  installments: 1, installmentsPaid: null, excluded: false, recurringId: null, statement: null, confirmed: false, createdAt: 1, ...more,
});

test("새 기기에서 되살리면 모든 표와 사진이 그대로다", async () => {
  const a = await device();
  const url = await photo(a);
  const company = await a.spaces.create("회사", "blue");
  await a.notes.create({ title: "따옴표 ' \" 와 😀", content: JSON.stringify([{ type: "image", props: { url } }]) });
  await createNotesRepository(a.db, company, () => ++time).create({ title: "회사 메모" });
  await a.ledger.save("transactions", tx("t1", { tags: ["점심"] }));
  await a.db.execute("INSERT INTO food_places (id, name, lat, lng, created_at, updated_at) VALUES ('p', '국밥', 37.123456789, 127, 5, 6)");
  await a.ledger.remove("categories", "1ed6e000-0000-4000-8000-000000000010");
  const { bytes, missing } = await a.save("긴 비밀번호", { themes: [1] });
  expect(missing).toBe(0);

  const b = await device();
  const opened = await b.load(bytes, "긴 비밀번호");
  expect(opened.settings).toEqual({ themes: [1] });
  await opened.restore("fill");
  const [before, after] = [await a.dump(), await b.dump()];
  // 파일을 쓰는지는 기기에서 다시 센다.
  for (const f of [...before.files, ...after.files] as { unused_since: unknown }[]) delete f.unused_since;
  expect(after).toEqual(before);
  expect([...b.store.values()]).toEqual([...a.store.values()]);
  expect(await b.notes.search("회사")).toEqual([]);
});

test("채우기는 지운 것과 없는 것만 되살리고, 뒤에 고치거나 만든 것은 그대로 둔다", async () => {
  const d = await device();
  const url = await photo(d);
  const gone = await d.notes.create({ title: "지울 메모", content: JSON.stringify([{ type: "image", props: { url } }]) });
  const edited = await d.notes.create({ title: "고치기 전", content: body("전") });
  await d.ledger.save("transactions", tx("t1"));
  const { bytes } = await d.save();
  await d.notes.remove(gone.id);
  await d.notes.save(edited.id, "고친 뒤", body("뒤"));
  await d.notes.create({ title: "새 메모" });
  await d.ledger.remove("transactions", "t1");
  const id = url.split(":")[1];
  d.store.clear();
  await d.db.execute("DELETE FROM files WHERE id = $1", [id]);

  const opened = await d.load(bytes);
  const counts = await opened.preview("fill");
  expect(counts.get("notes")).toEqual({ added: 1, changed: 0, removed: 0 });
  expect(counts.get("files")).toEqual({ added: 1, changed: 0, removed: 0 });
  expect(await d.titles()).toEqual(["고친 뒤", "새 메모"]); // 미리 보기는 바꾸지 않는다.
  await opened.restore("fill");
  expect(await d.titles()).toEqual(["고친 뒤", "새 메모", "지울 메모"]);
  expect((await d.ledger.load()).transactions.map((t) => t.id)).toEqual(["t1"]);
  expect(d.store.has(id)).toBe(true);
  expect([...(await (await d.load(bytes)).preview("fill")).values()].every((c) => c.added + c.changed + c.removed === 0)).toBe(true);
});

test("되돌리기는 백업한 때와 같게 만들고, 밀려난 글은 이전 버전에 남긴다", async () => {
  const d = await device();
  const kept = await d.notes.create({ title: "메모", content: body("처음") });
  const gone = await d.notes.create({ title: "지울 메모" });
  await d.ledger.save("transactions", tx("t1"));
  const before = await d.dump();
  const { bytes } = await d.save();
  await d.notes.save(kept.id, "메모", body("나중"));
  await d.notes.remove(gone.id);
  await d.notes.create({ title: "새 메모" });
  await d.ledger.save("transactions", tx("t2"));
  await d.ledger.save("transactions", tx("t1", { amount: 1 }));

  await d.restore(bytes, "revert");
  const after = await d.dump();
  const plain = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ updated_at: _, ...r }) => r);
  for (const table of Object.keys(SYNCED).filter((t) => t !== "note_versions")) expect(plain(after[table]), table).toEqual(plain(before[table]));
  expect(after.note_versions).toMatchObject([{ note_id: kept.id, content: body("나중"), reason: "restore" }]);
});

test("되살려도 지금 걸린 잠금은 그대로다", async () => {
  const d = await device();
  const group = await d.notes.create({ kind: "group", title: "일기" });
  const { bytes } = await d.save();
  await d.notes.setPassword(group.id, "1234", "");
  await d.ledger.save("lock", { id: "lock", stored: "해시" });
  const lock = () => d.db.select("SELECT lock, (SELECT stored FROM ledger_lock WHERE deleted = 0) AS stored FROM notes WHERE id = $1", [group.id]);
  const locked = await lock();
  for (const mode of ["fill", "revert"] as const) {
    await d.restore(bytes, mode);
    expect(await lock()).toEqual(locked);
  }
});

test("되돌려도 저절로 적힌 고정 내역은 지우지 않는다", async () => {
  const d = await device();
  await d.db.execute(`INSERT INTO ledger_recurring (id, type, amount, freq, start_date, posted_through, created_at, updated_at) VALUES ('r', 'expense', 5, 'month', '2026-01-01', '2026-12-31', 1, 1)`);
  const { bytes } = await d.save();
  await d.ledger.insertIfAbsent("transactions", tx("auto", { recurringId: "r" }));
  await d.db.execute("UPDATE ledger_recurring SET posted_through = '2027-01-31', amount = 9, updated_at = 2");
  await d.restore(bytes, "revert");
  expect((await d.ledger.load()).transactions.map((t) => t.id)).toEqual(["auto"]);
  expect(await d.db.select("SELECT amount, posted_through FROM ledger_recurring")).toEqual([{ amount: 5, posted_through: "2027-01-31" }]);
});

test("틀린 비밀번호, 다른 파일, 깨지거나 잘린 파일은 아무것도 바꾸지 않는다", async () => {
  const a = await device();
  await photo(a);
  await a.notes.create({ title: "메모" });
  const { bytes } = await a.save("비밀번호");
  const open = (await a.save()).bytes;
  expect(new TextDecoder("latin1").decode(open)).not.toContain("a.png");

  const b = await device();
  const before = await b.dump();
  await expect(b.load(bytes, "다른 것")).rejects.toThrow(WrongPassword);
  await expect(b.load(new TextEncoder().encode("PK 다른 파일입니다"))).rejects.toThrow("백업 파일이 아닙니다");
  await expect(b.load(open.slice(0, 400))).rejects.toThrow("끝까지 저장되지 않았습니다");
  // 사진까지 다 있지만 맨 끝 조각만 없다.
  await expect(b.restore(open.slice(0, -10), "fill")).rejects.toThrow("끝까지 저장되지 않았습니다");
  const flipped = open.slice();
  flipped[flipped.length - 60] ^= 1;
  await expect(b.restore(flipped, "fill")).rejects.toThrow("깨졌거나");
  expect(await b.dump()).toEqual(before);
  expect(b.store.size).toBe(0);
});

test("새 버전 앱의 백업은 막고, 예전 버전의 백업은 없는 열을 기본값으로 채운다", async () => {
  const a = await device();
  await a.notes.create({ title: "메모" });
  await a.db.execute("ALTER TABLE notes ADD COLUMN mood TEXT NOT NULL DEFAULT '보통'");
  const newer = (await a.save()).bytes;
  const b = await device();
  await expect(b.load(newer)).rejects.toThrow("앱을 업데이트");
  await b.notes.create({ title: "예전" });
  const older = (await b.save()).bytes;
  await a.restore(older, "fill");
  expect(await a.titles()).toEqual(["메모", "예전"]);
});

test("이 기기에 내용이 없는 사진은 세어서 알리고, 쓰다 실패하면 파일을 남기지 않는다", async () => {
  const d = await device();
  await photo(d);
  d.store.clear();
  expect((await d.save()).missing).toBe(1);
  const to = target();
  const full = { ...to.writer, finish: () => Promise.reject(new Error("자리 없음")) };
  await expect(d.backups.create(full, {})).rejects.toThrow("자리 없음");
  expect(to.empty()).toBe(true);
});
