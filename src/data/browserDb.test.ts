import first from "../../migrations/0001_notes.sql?raw";
import second from "../../migrations/0002_note_pages.sql?raw";
import initSqlJs from "sql.js";
import { expect, test } from "vitest";
import { migrate, wrap } from "./browserDb";
import { createNotesRepository } from "./notes";

test("나중에 들어온 낮은 번호도 한 번만 적용한다", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  const one = { version: 1, sql: "CREATE TABLE a (x)" };
  const three = { version: 3, sql: "CREATE TABLE c (x)" };
  const four = { version: 4, sql: "CREATE TABLE d (x)" };
  migrate(db, [one, four]);
  migrate(db, [one, three, four]);
  migrate(db, [one, three, four]);
  expect(db.exec("SELECT version FROM _migrations ORDER BY version")[0].values.flat()).toEqual([1, 3, 4]);
});

test("예전 방식으로 만든 저장소를 이어서 쓴다", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.exec("CREATE TABLE a (x); PRAGMA user_version = 1;");
  migrate(db, [
    { version: 1, sql: "CREATE TABLE a (x)" },
    { version: 2, sql: "CREATE TABLE b (x)" },
  ]);
  expect(db.exec("SELECT version FROM _migrations ORDER BY version")[0].values.flat()).toEqual([1, 2]);
});

test("0001로 만든 메모가 0002 뒤에도 순서와 내용을 지킨다", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  const one = { version: 1, sql: first };
  migrate(db, [one]);
  db.exec("INSERT INTO notes (id, title, created_at, updated_at) VALUES ('b', '나중', 20, 25), ('a', '먼저', 10, 30)");
  migrate(db, [one, { version: 2, sql: second }]);
  const notes = createNotesRepository(wrap(db, async () => {}));
  await notes.create({ title: "새것" });
  expect((await notes.list()).map((n) => [n.title, n.sortKey])).toEqual([["먼저", "e00000"], ["나중", "e00001"], ["새것", "e00002"]]);
});
