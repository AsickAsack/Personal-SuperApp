/** SQLite 접근의 최소 인터페이스. 앱은 tauriDb, 일반 브라우저는 browserDb가 구현한다. */
export interface SqlDb {
  execute(sql: string, params?: unknown[]): Promise<void>;
  select<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** 여러 문장을 한 트랜잭션으로 묶는다. 하나라도 실패하면 모두 없던 일이 된다. */
  batch(statements: Statement[]): Promise<void>;
}
export type Statement = [sql: string, params?: unknown[]];

/** 진행 중인 쓰기를 세어, 창을 닫기 전에 모두 끝났는지 알 수 있게 한다. */
export function trackWrites(db: SqlDb) {
  let active = 0;
  const tracked =
    <A extends unknown[]>(write: (...args: A) => Promise<void>) =>
    async (...args: A) => {
      active++;
      try {
        await write(...args);
      } finally {
        active--;
      }
    };
  return {
    db: { select: db.select, execute: tracked(db.execute), batch: tracked(db.batch) } satisfies SqlDb,
    /** 여러 문장으로 된 저장의 사이를 끝으로 착각하지 않도록 잠시 조용해야 끝난 것으로 본다. */
    async settled(limit = 3000) {
      const end = Date.now() + limit;
      for (let quiet = 0; quiet < 3 && Date.now() < end; quiet = active ? 0 : quiet + 1) {
        await new Promise((done) => setTimeout(done, 20));
      }
    },
  };
}

/** 쓰기가 끝날 때마다 알린다. */
export const notifyWrites = (db: SqlDb, onWrite: () => void): SqlDb => ({
  select: db.select,
  execute: (...args) => db.execute(...args).then(onWrite),
  batch: (...args) => db.batch(...args).then(onWrite),
});

export const isTauri = () => "__TAURI_INTERNALS__" in window;
