import type { SqlDb, Statement } from "./db";

/** 쓰기가 끝날 때마다 불린다. 다시 읽는 약속을 돌려주면 쓰기는 그것까지 기다린다. */
export type Listener = () => unknown;

/**
 * 행을 통째로 저장하는 단순한 저장소의 공통 부분. 쓰기가 끝날 때마다 구독자에게 알린다.
 * 쓰기는 구독자가 다시 읽은 뒤에 끝난다. 그래야 저장하자마자 그 기록을 열어도 화면이 이미 알고 있다.
 */
export function createRows(db: SqlDb, now: () => number) {
  const listeners = new Set<Listener>();
  const write = async (statements: Statement[]) => {
    await db.batch(statements);
    // 다시 읽지 못해도 저장은 된 것이다.
    await Promise.allSettled([...listeners].map((l) => l()));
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
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
