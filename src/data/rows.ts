import type { SqlDb, Statement } from "./db";

/** 행을 통째로 저장하는 단순한 저장소의 공통 부분. 쓰기가 끝날 때마다 구독자에게 알린다. */
export function createRows(db: SqlDb, now: () => number) {
  const listeners = new Set<() => void>();
  const write = async (statements: Statement[]) => {
    await db.batch(statements);
    listeners.forEach((l) => l());
  };
  const marked = (table: string, deleted: 0 | 1, id: string): Statement => [`UPDATE ${table} SET deleted = ${deleted}, updated_at = $1 WHERE id = $2`, [now(), id]];
  return {
    write,
    /** 없으면 만들고, 지운 것이면 되살린다. */
    upsert(table: string, values: Record<string, string | number | null>): Statement {
      const at = now();
      const names = [...Object.keys(values), "created_at", "updated_at"];
      const set = names.filter((n) => n !== "id" && n !== "created_at").map((n) => `${n} = excluded.${n}`);
      return [
        `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(", ")})
         ON CONFLICT (id) DO UPDATE SET ${set.join(", ")}, deleted = 0`,
        [...Object.values(values), at, at],
      ];
    },
    marked,
    remover: (table: string) => (id: string) => write([marked(table, 1, id)]),
    restorer: (table: string) => (id: string) => write([marked(table, 0, id)]),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
