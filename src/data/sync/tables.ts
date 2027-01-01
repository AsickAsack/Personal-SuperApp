import type { SqlDb, Statement } from "../db";
import { extractText, normalizeText } from "../noteText";

export type Row = Record<string, string | number | null>;

export interface SyncedTable {
  /** 함께 바뀌어야 말이 되는 열. 두 기기가 같은 묶음을 고치면 늦은 쪽의 묶음을 통째로 쓴다. 묶지 않은 열은 하나씩 합친다. */
  groups?: string[][];
  /** 밀린 쪽을 이전 버전으로 남길 글. groups의 첫 묶음이고, 고친 시각 edited_at이 있어야 한다. 다른 기기가 지운 뒤에 이 글을 고쳤으면 되살린다. */
  keepsText?: boolean;
  /** 다른 열에서 계산하는 열. 서버로 보내지 않고 받은 기기에서 다시 만든다. */
  derived?: { columns: string[]; from: (row: Row) => Row };
}

/**
 * 서버와 맞추는 표. 새 표를 만들면 여기나 LOCAL_ONLY에 넣는다(넣지 않으면 시험이 실패한다).
 * 표에는 id, updated_at, deleted가 있어야 하고, NOT NULL인 새 열에는 기본값이 있어야 한다.
 */
export const SYNCED: Record<string, SyncedTable> = {
  spaces: {},
  notes: {
    groups: [["title", "content", "edited_at"], ["parent_id", "sort_key", "space_id"]],
    keepsText: true,
    derived: { columns: ["search_text"], from: (row) => ({ search_text: normalizeText(extractText(String(row.content))) }) },
  },
  note_versions: {},
  files: {},
  calendars: {},
  events: { groups: [["all_day", "start_date", "end_date", "start_at", "end_at", "tz", "recurrence"]] },
  event_exceptions: {},
  projects: {},
  project_groups: {},
  project_statuses: {},
  project_items: { groups: [["parent_id", "group_id", "sort_key"]] },
  project_columns: { groups: [["type", "options"]] },
  project_values: {},
  project_updates: {},
  project_notes: {},
  project_images: {},
  ledger_accounts: {},
  ledger_categories: {},
  ledger_transactions: { groups: [["type", "amount", "account_id", "to_account_id", "category_id", "installments", "installments_paid", "confirmed"]] },
  ledger_recurring: { groups: [["type", "amount", "account_id", "to_account_id", "category_id"], ["freq", "every", "start_date", "end_date"]] },
  ledger_budgets: {},
  ledger_lock: {},
  food_places: { groups: [["lat", "lng"]] },
  food_visits: {},
  food_photos: {},
  reviews: { groups: [["status", "started_on", "ended_on"], ["cover", "cover_x", "cover_y", "cover_zoom"]] },
  review_photos: {},
};
export const LOCAL_ONLY = ["sync_state", "sync_outbox", "sync_extra", "ledger_inbox"];

/** 표마다 서버와 맞추는 열 */
export type Schema = Record<string, string[]>;

export async function readSchema(db: SqlDb): Promise<Schema> {
  const schema: Schema = {};
  for (const [table, { derived }] of Object.entries(SYNCED)) {
    const columns = await db.select<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`);
    schema[table] = columns.map((c) => c.name).filter((name) => !derived?.columns.includes(name));
  }
  return schema;
}

/** 행을 고칠 때마다 sync_outbox에 적는 트리거. 저장소 코드는 동기화를 몰라도 된다. */
export function createTriggers(schema: Schema): Statement[] {
  return Object.entries(schema).flatMap(([table, columns]) => {
    const old = `json_object(${columns.map((c) => `'${c}', OLD.${c}`).join(", ")})`;
    const note = (base: string) => `BEGIN
      UPDATE sync_state SET changes = changes + 1;
      INSERT INTO sync_outbox (tbl, row_id, version, base) SELECT '${table}', NEW.id, changes, ${base} FROM sync_state WHERE true
        ON CONFLICT (tbl, row_id) DO UPDATE SET version = excluded.version;
    END`;
    const mine = "(SELECT applying FROM sync_state) = 0";
    return [
      [`CREATE TRIGGER sync_${table}_insert AFTER INSERT ON ${table} WHEN ${mine} ${note("NULL")}`],
      [`CREATE TRIGGER sync_${table}_update AFTER UPDATE ON ${table} WHEN ${mine} AND NEW.updated_at IS NOT OLD.updated_at ${note(old)}`],
    ] satisfies Statement[];
  });
}

export const dropTriggers = (): Statement[] =>
  Object.keys(SYNCED).flatMap((table) => [[`DROP TRIGGER IF EXISTS sync_${table}_insert`], [`DROP TRIGGER IF EXISTS sync_${table}_update`]] satisfies Statement[]);

/** 표의 모든 행을 올릴 것으로 적는다. 서버와 같던 때를 모르므로 base는 비운다. */
export const enqueueAll = (tables: string[]): Statement[] =>
  tables.map((table) => [
    `INSERT INTO sync_outbox (tbl, row_id, version, base) SELECT '${table}', id, 0, NULL FROM ${table} WHERE true
     ON CONFLICT (tbl, row_id) DO UPDATE SET base = NULL`,
  ]);
