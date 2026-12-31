import initSqlJs from "sql.js";
import { beforeEach, expect, test } from "vitest";
import { migrate, wrap } from "./browserDb";
import { createNotesRepository, type NotesRepository } from "./notes";
import type { SqlDb } from "./db";

let db: SqlDb;
let notes: NotesRepository;
let clock = 1000;

beforeEach(async () => {
  const SQL = await initSqlJs();
  const raw = new SQL.Database();
  migrate(raw);
  migrate(raw); // 두 번 실행해도 안전해야 한다
  db = wrap(raw, async () => {});
  notes = createNotesRepository(db, () => ++clock);
});

test("저장한 제목과 본문을 그대로 돌려준다", async () => {
  const { id } = await notes.create();
  await notes.save(id, "회의", '[{"text":"닭볶음탕 🍲 \'\\""}]');
  expect(await notes.get(id)).toMatchObject({ title: "회의", content: '[{"text":"닭볶음탕 🍲 \'\\""}]' });
});

test("최근에 고친 메모가 위에 온다", async () => {
  const a = await notes.create();
  const b = await notes.create();
  expect((await notes.list()).map((n) => n.id)).toEqual([b.id, a.id]);
  await notes.save(a.id, "a", "[]");
  expect((await notes.list()).map((n) => n.id)).toEqual([a.id, b.id]);
});

test("삭제는 표시만 하고, 뒤늦은 저장이 되살리지 않는다", async () => {
  const { id } = await notes.create();
  await notes.remove(id);
  await notes.save(id, "늦은 저장", "[]");
  expect(await notes.list()).toEqual([]);
  expect(await notes.get(id)).toBeUndefined();
  expect(await db.select("SELECT deleted, title FROM notes")).toEqual([{ deleted: 1, title: "" }]);
});
