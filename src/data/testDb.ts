import initSqlJs from "sql.js";
import { migrate, wrap } from "./browserDb";

/** 시험용 메모리 DB */
export async function openTestDb() {
  const SQL = await initSqlJs();
  const raw = new SQL.Database();
  migrate(raw);
  return wrap(raw, async () => {});
}
