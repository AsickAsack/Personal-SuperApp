import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import type { SqlDb } from "./db";
import type { ByteStore } from "./files";

// 스키마 마이그레이션은 src-tauri/src/lib.rs에서 같은 migrations/*.sql로 실행된다.
export async function openTauriDb(): Promise<{ db: SqlDb; files: ByteStore }> {
  const db = await Database.load("sqlite:superapp.db");
  return {
    db: {
      async execute(sql, params = []) {
        await db.execute(sql, params);
      },
      batch: (statements) => invoke("sql_batch", { statements: statements.map(([sql, params = []]) => [sql, params]) }),
      select: <T>(sql: string, params: unknown[] = []) => db.select<T[]>(sql, params),
    },
    files: {
      write: (id, bytes) => invoke("write_file", bytes, { headers: { "file-id": id } }),
      async read(id) {
        const bytes = new Uint8Array(await invoke<ArrayBuffer>("read_file", { id }));
        return bytes.length ? bytes : undefined;
      },
      remove: (id) => invoke("remove_file", { id }),
      list: () => invoke("list_files"),
    },
  };
}
