/** SQLite 접근의 최소 인터페이스. 앱은 tauriDb, 일반 브라우저는 browserDb가 구현한다. */
export interface SqlDb {
  execute(sql: string, params?: unknown[]): Promise<void>;
  select<T>(sql: string, params?: unknown[]): Promise<T[]>;
}

export const isTauri = () => "__TAURI_INTERNALS__" in window;
