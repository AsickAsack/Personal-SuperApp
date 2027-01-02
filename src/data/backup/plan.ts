import type { SqlDb, Statement } from "../db";
import { readSchema, SYNCED, type Row, type Schema } from "../sync/tables";

/**
 * fill   지금 있는 것은 그대로 두고, 없는 것과 지운 것을 되살린다. 양쪽에 다 있으면 나중에 고친 쪽을 쓴다.
 * revert 백업한 때의 내용으로 되돌린다. 그 뒤에 만든 것은 지우고 고친 것은 예전 내용으로 바꾼다.
 */
export type RestoreMode = "fill" | "revert";
/** 표 이름 → 백업에 든 행 */
export type BackupRows = Map<string, Row[]>;
export interface Count {
  added: number;
  changed: number;
  removed: number;
}

interface Rule {
  /** 이 기기에 이미 있는 행이면 바꾸지 않는 열 */
  keep?: string[];
  /** 이 기기에 이미 있는 행은 건드리지 않는다. */
  addOnly?: boolean;
  /** 백업에 없어도 지우지 않는다. */
  stays?: true | ((row: Row, backup: (table: string, id: unknown) => boolean) => boolean);
}
const RULES: Record<string, Rule> = {
  // 잠금은 언제나 지금 것을 따른다. 되살렸다고 잠금이 풀리거나, 잊은 예전 비밀번호로 다시 잠기지 않는다.
  notes: { keep: ["lock"] },
  ledger_lock: { addOnly: true, stays: true },
  // 밀려난 글을 찾아볼 수 있게 이전 버전은 남긴다.
  note_versions: { stays: true },
  // 쓰지 않게 된 파일은 fileCleanup이 지운다. 쓰는지는 이 기기에서 다시 센다.
  files: { keep: ["unused_since"], stays: true },
  // 저절로 적은 내역을 지우면 같은 id로 다시 만들지 못해 영영 빠진다. 어디까지 적었는지도 지금 것이 맞다.
  ledger_recurring: { keep: ["posted_through"] },
  ledger_transactions: {
    stays: (row, backup) => (row.recurring_id !== null && backup("ledger_recurring", row.recurring_id)) || (row.statement !== null && backup("ledger_accounts", row.to_account_id)),
  },
};

/** 백업을 만든 앱이 이 앱보다 새것이면 모르는 표나 열이 있다. 일부만 되살리면 잃는 줄 모르고 잃는다. */
export function checkSchema(backup: Schema, current: Schema) {
  const unknown = Object.entries(backup).some(([table, columns]) => !current[table] || columns.some((c) => !current[table].includes(c)));
  if (unknown) throw new Error("새 버전 앱에서 만든 백업입니다. 앱을 업데이트한 뒤 다시 시도하세요.");
}

/**
 * 되살리는 데 필요한 쓰기를 계산한다. 쓰지는 않는다.
 * 이 기기에 없던 행은 백업의 수정 시각을 그대로 쓴다. 그래야 나중에 서버에 연결해도 서버의 더 새로운 내용을 덮지 않는다.
 * 지금 내용을 일부러 바꾸는 행은 지금 시각을 적어 다른 기기에도 전해지게 한다.
 */
export async function planRestore(db: SqlDb, backup: BackupRows, mode: RestoreMode, clock: { now: () => number; saw: (at: number) => void }) {
  const schema = await readSchema(db);
  const current = new Map<string, Map<string, Row>>();
  for (const table of backup.keys()) {
    const rows = await db.select<Row>(`SELECT ${schema[table].join(", ")} FROM ${table}`);
    current.set(table, new Map(rows.map((r) => [r.id as string, r])));
  }
  for (const rows of [...backup.values(), ...[...current.values()].map((m) => m.values())]) for (const r of rows) clock.saw(Number(r.updated_at));
  const at = clock.now();

  const ids = new Map([...backup].map(([table, rows]) => [table, new Set(rows.filter((r) => !r.deleted).map((r) => r.id))]));
  const inBackup = (table: string, id: unknown) => ids.get(table)?.has(id as string) ?? false;
  const statements: Statement[] = [];
  const counts = new Map<string, Count>();
  for (const [table, rows] of backup) {
    const { keep = [], addOnly, stays } = RULES[table] ?? {};
    const existing = current.get(table)!;
    const count: Count = { added: 0, changed: 0, removed: 0 };
    const writes: Row[] = [];
    for (const old of rows) {
      const row = table === "files" && old.unused_since !== null ? { ...old, unused_since: at } : old;
      const now = existing.get(row.id as string);
      if (!now) {
        writes.push(row);
        if (!row.deleted) count.added++;
        continue;
      }
      if (addOnly || (now.deleted && row.deleted)) continue;
      const next = Object.fromEntries(Object.entries(row).filter(([c]) => !keep.includes(c)));
      if (!Object.entries(next).some(([c, v]) => c !== "updated_at" && c !== "created_at" && now[c] !== v)) continue;
      const revived = !!now.deleted && !row.deleted;
      const newer = Number(row.updated_at) > Number(now.updated_at);
      if (mode === "fill" && !revived && !newer) continue;
      writes.push({ ...now, ...next, updated_at: mode === "fill" && !revived ? row.updated_at : at });
      if (revived) count.added++;
      else if (row.deleted) count.removed++;
      else count.changed++;
      if (table === "notes" && !now.deleted) statements.push(...keepText(now, row, at));
    }
    statements.push(...upsert(table, writes));
    if (mode === "revert") {
      const known = new Set(rows.map((r) => r.id));
      // created_at이 0인 행은 앱이 저절로 만든 기본값이다. 백업을 만든 앱에 아직 없던 것일 수 있다.
      const gone = [...existing.values()].filter(
        (r) => !r.deleted && Number(r.created_at) > 0 && !known.has(r.id) && !(stays === true || stays?.(r, inBackup)),
      );
      count.removed += gone.length;
      if (gone.length) statements.push([`UPDATE ${table} SET deleted = 1, updated_at = $1 WHERE id IN (SELECT value FROM json_each($2))`, [at, JSON.stringify(gone.map((r) => r.id))]]);
    }
    counts.set(table, count);
  }
  return { statements, counts };
}

/** 지금 글이 백업의 글로 바뀌면 지금 글을 이전 버전으로 남긴다. */
function keepText(now: Row, next: Row, at: number): Statement[] {
  if ((now.title === next.title && now.content === next.content) || now.content === "[]") return [];
  return [
    [
      "INSERT INTO note_versions (id, note_id, title, content, reason, created_at, updated_at) VALUES ($1, $2, $3, $4, 'restore', $5, $6)",
      [crypto.randomUUID(), now.id, now.title, now.content, now.edited_at, at],
    ],
  ];
}

const CHUNK = 200;
/** 행이 많아도 문장이 적도록 JSON으로 묶어 넣는다. */
function upsert(table: string, rows: Row[]): Statement[] {
  const derived = SYNCED[table].derived;
  const byColumns = new Map<string, Row[]>();
  for (const row of rows) {
    const full = { ...row, ...derived?.from(row) };
    const key = JSON.stringify(Object.keys(full).sort());
    const group = byColumns.get(key);
    if (group) group.push(full);
    else byColumns.set(key, [full]);
  }
  return [...byColumns].flatMap(([key, group]) => {
    const columns = JSON.parse(key) as string[];
    const sql = `INSERT INTO ${table} (${columns.join(", ")}) SELECT ${columns.map((_, i) => `json_extract(value, '$[${i}]')`).join(", ")} FROM json_each($1) WHERE true
      ON CONFLICT (id) DO UPDATE SET ${columns.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ")}`;
    return Array.from({ length: Math.ceil(group.length / CHUNK) }, (_, i): Statement => [
      sql,
      [JSON.stringify(group.slice(i * CHUNK, (i + 1) * CHUNK).map((row) => columns.map((c) => row[c])))],
    ]);
  });
}
