import initSqlJs, { type Database, type SqlValue } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import type { SqlDb } from "./db";

const migrations = Object.entries(
  import.meta.glob<string>("../../migrations/*.sql", { query: "?raw", import: "default", eager: true }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, sql]) => sql);

export function migrate(db: Database) {
  const current = Number(db.exec("PRAGMA user_version")[0].values[0][0]);
  migrations.slice(current).forEach((sql, i) => {
    db.exec(`BEGIN; ${sql}; PRAGMA user_version = ${current + i + 1}; COMMIT;`);
  });
}

export function wrap(db: Database, persist: () => Promise<void>): SqlDb {
  return {
    async execute(sql, params = []) {
      db.run(sql, params as SqlValue[]);
      await persist();
    },
    async select<T>(sql: string, params: unknown[] = []) {
      const stmt = db.prepare(sql);
      try {
        stmt.bind(params as SqlValue[]);
        const rows: T[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject() as T);
        return rows;
      } finally {
        stmt.free();
      }
    },
  };
}

/** 화면 개발용: 메모리 SQLite를 IndexedDB에 통째로 저장한다. */
export async function openBrowserDb(): Promise<SqlDb> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const idb = await request(
    Object.assign(indexedDB.open("superapp", 1), {
      onupgradeneeded(this: IDBOpenDBRequest) {
        this.result.createObjectStore("files");
      },
    }),
  );
  const saved = await request<Uint8Array | undefined>(
    idb.transaction("files").objectStore("files").get("db"),
  );
  const db = new SQL.Database(saved);
  migrate(db);
  return wrap(db, async () => {
    await request(idb.transaction("files", "readwrite").objectStore("files").put(db.export(), "db"));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
