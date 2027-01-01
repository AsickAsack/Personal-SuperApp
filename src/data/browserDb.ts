import initSqlJs, { type Database, type SqlValue } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import type { SqlDb } from "./db";
import type { ByteStore } from "./files";

/** 파일 이름 앞의 번호가 버전이다. 앱(src-tauri/build.rs)도 같은 규칙을 쓴다. */
const migrations = Object.entries(
  import.meta.glob<string>("../../migrations/*.sql", { query: "?raw", import: "default", eager: true }),
)
  .map(([path, sql]) => ({ version: Number(/(\d+)_[^/]*$/.exec(path)![1]), sql }))
  .sort((a, b) => a.version - b.version);

/** 적용한 번호를 기록하므로, 다른 브랜치의 낮은 번호가 나중에 들어와도 빠지지 않는다. */
export function migrate(db: Database, list = migrations) {
  db.exec("CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY)");
  // 예전에는 파일 개수를 user_version에 적었다. 그때 있던 파일은 0001뿐이다.
  if (Number(db.exec("PRAGMA user_version")[0].values[0][0]) > 0) {
    db.exec("INSERT OR IGNORE INTO _migrations VALUES (1); PRAGMA user_version = 0;");
  }
  const applied = new Set(db.exec("SELECT version FROM _migrations")[0]?.values.map(([v]) => Number(v)));
  for (const { version, sql } of list) {
    if (applied.has(version)) continue;
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.exec(`INSERT INTO _migrations VALUES (${version})`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

/** 앱(sqlx)처럼 $1, $2를 나온 순서가 아니라 번호로 연결한다. */
const named = (params: unknown[]) => Object.fromEntries(params.map((value, i) => [`$${i + 1}`, value as SqlValue]));

export function wrap(db: Database, persist: () => Promise<void>): SqlDb {
  return {
    async execute(sql, params = []) {
      db.run(sql, named(params));
      await persist();
    },
    async batch(statements) {
      db.run("BEGIN");
      try {
        for (const [sql, params = []] of statements) db.run(sql, named(params));
        db.run("COMMIT");
      } catch (error) {
        db.run("ROLLBACK");
        throw error;
      }
      await persist();
    },
    async select<T>(sql: string, params: unknown[] = []) {
      const stmt = db.prepare(sql);
      try {
        stmt.bind(named(params));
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
export async function openBrowserDb(): Promise<{ db: SqlDb; files: ByteStore }> {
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
  const files = (mode?: IDBTransactionMode) => idb.transaction("files", mode).objectStore("files");
  return {
    db: wrap(db, async () => {
      await request(files("readwrite").put(db.export(), "db"));
    }),
    files: {
      async write(id, bytes) {
        await request(files("readwrite").put(bytes, `file:${id}`));
      },
      read: (id) => request<Uint8Array | undefined>(files().get(`file:${id}`)),
      async remove(id) {
        await request(files("readwrite").delete(`file:${id}`));
      },
      list: async () => (await request(files().getAllKeys())).map(String).filter((k) => k.startsWith("file:")).map((k) => k.slice(5)),
    },
  };
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
