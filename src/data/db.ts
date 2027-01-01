/** SQLite 접근의 최소 인터페이스. 앱은 tauriDb, 일반 브라우저는 browserDb가 구현한다. */
export interface SqlDb {
  execute(sql: string, params?: unknown[]): Promise<void>;
  select<T>(sql: string, params?: unknown[]): Promise<T[]>;
}

/** 진행 중인 쓰기를 세어, 창을 닫기 전에 모두 끝났는지 알 수 있게 한다. */
export function trackWrites(db: SqlDb) {
  let active = 0;
  return {
    db: {
      select: db.select,
      async execute(sql, params = []) {
        active++;
        try {
          await db.execute(sql, params);
        } finally {
          active--;
        }
      },
    } satisfies SqlDb,
    /** 여러 문장으로 된 저장의 사이를 끝으로 착각하지 않도록 잠시 조용해야 끝난 것으로 본다. */
    async settled(limit = 3000) {
      const end = Date.now() + limit;
      for (let quiet = 0; quiet < 3 && Date.now() < end; quiet = active ? 0 : quiet + 1) {
        await new Promise((done) => setTimeout(done, 20));
      }
    },
  };
}

export const isTauri = () => "__TAURI_INTERNALS__" in window;
