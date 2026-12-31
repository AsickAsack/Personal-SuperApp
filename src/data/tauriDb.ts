import Database from "@tauri-apps/plugin-sql";
import type { SqlDb } from "./db";

// 스키마 마이그레이션은 src-tauri/src/lib.rs에서 같은 migrations/*.sql로 실행된다.
export async function openTauriDb(): Promise<SqlDb> {
  const db = await Database.load("sqlite:superapp.db");
  return {
    async execute(sql, params = []) {
      await db.execute(sql, params);
    },
    select: <T>(sql: string, params: unknown[] = []) => db.select<T[]>(sql, params),
  };
}
