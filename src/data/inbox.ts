import type { SqlDb, Statement } from "./db";

/** 폰에서 읽은 결제 알림 하나. 원문은 이 기기에만 있다. */
export interface CardAlert {
  id: string;
  /** 알림을 보낸 앱의 패키지 이름 */
  app: string;
  appName: string;
  title: string;
  text: string;
  postedAt: number;
}
export type AlertState = "new" | "done" | "skipped";
export interface InboxAlert extends CardAlert {
  state: AlertState;
  /** 다른 알림과 합치지 않는다. */
  alone: boolean;
  /** 저장한 내역 */
  txId: string | null;
}

/** 처리한 알림의 원문은 이만큼 지나면 지운다. */
const KEEP = 90 * 86_400_000;

export interface InboxRepository {
  /** 오래된 것부터 */
  list(): Promise<InboxAlert[]>;
  /** 이미 있는 알림은 그대로 둔다. */
  add(alerts: CardAlert[]): Promise<void>;
  setState(ids: string[], state: AlertState, txId?: string | null): Promise<void>;
  separate(ids: string[]): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export function createInboxRepository(db: SqlDb, now: () => number = Date.now): InboxRepository {
  const listeners = new Set<() => void>();
  const write = async (statements: Statement[]) => {
    await db.batch(statements);
    listeners.forEach((l) => l());
  };
  return {
    async list() {
      const rows = await db.select<Omit<InboxAlert, "alone"> & { alone: number }>(
        `SELECT id, app, app_name AS "appName", title, text, posted_at AS "postedAt", state, alone, tx_id AS "txId" FROM ledger_inbox ORDER BY posted_at, id`,
      );
      return rows.map((row) => ({ ...row, alone: row.alone === 1 }));
    },
    add: (alerts) =>
      write([
        ...alerts.map((a): Statement => [
          "INSERT INTO ledger_inbox (id, app, app_name, title, text, posted_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING",
          [a.id, a.app, a.appName, a.title, a.text, a.postedAt],
        ]),
        ["DELETE FROM ledger_inbox WHERE state <> 'new' AND posted_at < $1", [now() - KEEP]],
      ]),
    setState: (ids, state, txId = null) => write(ids.map((id) => ["UPDATE ledger_inbox SET state = $1, tx_id = $2 WHERE id = $3", [state, txId, id]])),
    separate: (ids) => write(ids.map((id) => ["UPDATE ledger_inbox SET alone = 1 WHERE id = $1", [id]])),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
