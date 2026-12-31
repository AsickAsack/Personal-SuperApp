import initSqlJs from "sql.js";
import { expect, test } from "vitest";
import { migrate } from "./browserDb";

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
