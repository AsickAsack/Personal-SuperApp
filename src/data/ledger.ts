import type { SqlDb } from "./db";

export type AccountKind = "cash" | "bank" | "savings" | "invest" | "property" | "loan" | "credit" | "debit";
export type TxType = "expense" | "income" | "transfer" | "adjust";
export type Freq = "week" | "month" | "year";

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  openingBalance: number;
  openedOn: string;
  memo: string;
  sort: number;
  archived: boolean;
  inTotal: boolean;
  payAccountId: string | null;
  closingDay: number | null;
  payDay: number | null;
  autoPay: boolean;
  creditLimit: number | null;
  monthlyTarget: number | null;
}

export interface Category {
  id: string;
  kind: "expense" | "income";
  parentId: string | null;
  name: string;
  icon: string;
  sort: number;
}

export interface Tx {
  id: string;
  type: TxType;
  date: string;
  amount: number;
  accountId: string | null;
  toAccountId: string | null;
  categoryId: string | null;
  payee: string;
  memo: string;
  tags: string[];
  installments: number;
  /** 앱에 적기 전부터 갚던 할부면 그때까지 낸 횟수. amount와 installments에는 남은 것을 적는다. */
  installmentsPaid: number | null;
  excluded: boolean;
  recurringId: string | null;
  statement: string | null;
  /** 금액이 매번 다른 고정 내역에서, 예상 금액을 실제 금액으로 확인했는지 */
  confirmed: boolean;
  createdAt: number;
}

export interface Recurring {
  id: string;
  type: Exclude<TxType, "adjust">;
  amount: number;
  accountId: string | null;
  toAccountId: string | null;
  categoryId: string | null;
  payee: string;
  memo: string;
  freq: Freq;
  every: number;
  startDate: string;
  endDate: string | null;
  postedThrough: string | null;
  active: boolean;
  /** 금액이 매번 다르면 그렇게 정한 날. 이날부터 기록한 내역은 amount가 예상 금액이라 확인해야 한다. */
  variesFrom: string | null;
}

export interface Budget {
  id: string;
  categoryId: string | null;
  startMonth: string;
  amount: number;
}

/** 자산 비밀번호. 한 행만 있다. stored가 비어 있으면 잠그지 않는다. */
export interface AssetLock {
  id: string;
  stored: string;
}

export interface LedgerRows {
  accounts: Account;
  categories: Category;
  transactions: Tx;
  recurring: Recurring;
  budgets: Budget;
  lock: AssetLock;
}
export type LedgerTable = keyof LedgerRows;
export type LedgerData = { [T in LedgerTable]: LedgerRows[T][] };

const COLUMNS: { [T in LedgerTable]: Exclude<keyof LedgerRows[T], "createdAt">[] } = {
  accounts: [
    "id", "name", "kind", "openingBalance", "openedOn", "memo", "sort", "archived", "inTotal",
    "payAccountId", "closingDay", "payDay", "autoPay", "creditLimit", "monthlyTarget",
  ],
  categories: ["id", "kind", "parentId", "name", "icon", "sort"],
  transactions: [
    "id", "type", "date", "amount", "accountId", "toAccountId", "categoryId", "payee", "memo",
    "tags", "installments", "installmentsPaid", "excluded", "recurringId", "statement", "confirmed",
  ],
  recurring: [
    "id", "type", "amount", "accountId", "toAccountId", "categoryId", "payee", "memo",
    "freq", "every", "startDate", "endDate", "postedThrough", "active", "variesFrom",
  ],
  budgets: ["id", "categoryId", "startMonth", "amount"],
  lock: ["id", "stored"],
};
const BOOLEANS = new Set(["archived", "inTotal", "autoPay", "excluded", "active", "confirmed"]);
const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

export interface LedgerRepository {
  /** 삭제되지 않은 모든 행. 한 사람의 가계부라 전부 메모리에 올려 계산한다. */
  load(): Promise<LedgerData>;
  /** 내용, 메모, 태그에 검색어가 들어 있는 최근 내역. 빈 검색어면 아무것도 찾지 않는다. */
  searchTransactions(query: string, limit: number): Promise<Pick<Tx, "id" | "type" | "date" | "amount" | "payee" | "memo">[]>;
  save<T extends LedgerTable>(table: T, row: LedgerRows[T]): Promise<void>;
  /** 같은 id가 이미 있으면(삭제 표시된 행 포함) 아무것도 하지 않는다. 자동 생성이 삭제를 되살리지 않게 한다. */
  insertIfAbsent<T extends LedgerTable>(table: T, row: LedgerRows[T]): Promise<void>;
  remove(table: LedgerTable, id: string): Promise<void>;
}

export function createLedgerRepository(db: SqlDb, now: () => number = Date.now): LedgerRepository {
  const read = async <T extends LedgerTable>(table: T): Promise<LedgerRows[T][]> => {
    const fields = [...COLUMNS[table].map(String), ...(table === "transactions" ? ["createdAt"] : [])];
    const rows = await db.select<Record<string, unknown>>(
      `SELECT ${fields.map((f) => `${snake(f)} AS "${f}"`).join(", ")} FROM ledger_${table} WHERE deleted = 0`,
    );
    for (const row of rows) {
      for (const key in row) if (BOOLEANS.has(key)) row[key] = row[key] === 1;
      if (table === "transactions") row.tags = JSON.parse(row.tags as string);
    }
    return rows as unknown as LedgerRows[T][];
  };

  const insert = async <T extends LedgerTable>(table: T, row: LedgerRows[T], conflict: string, updatedAt?: number) => {
    const fields = COLUMNS[table].map(String);
    const at = now();
    const values = fields.map((f) => {
      const value = (row as unknown as Record<string, unknown>)[f];
      return typeof value === "boolean" ? Number(value) : Array.isArray(value) ? JSON.stringify(value) : (value ?? null);
    });
    const createdAt = (row as Partial<Tx>).createdAt ?? at;
    const columns = [...fields.map(snake), "created_at", "updated_at"];
    await db.execute(
      `INSERT INTO ledger_${table} (${columns.join(", ")}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")}) ON CONFLICT (id) DO ${conflict}`,
      [...values, createdAt, updatedAt ?? at],
    );
  };

  return {
    async load() {
      const [accounts, categories, transactions, recurring, budgets, lock] = await Promise.all([
        read("accounts"), read("categories"), read("transactions"), read("recurring"), read("budgets"), read("lock"),
      ]);
      return { accounts, categories, transactions, recurring, budgets, lock };
    },
    async searchTransactions(query, limit) {
      const text = query.trim().normalize("NFC");
      if (!text) return [];
      return db.select(
        `SELECT id, type, date, amount, payee, memo FROM ledger_transactions
         WHERE deleted = 0 AND instr(lower(payee || char(10) || memo || char(10) || tags), lower($1)) > 0
         ORDER BY date DESC, created_at DESC LIMIT $2`,
        [text, limit],
      );
    },
    save(table, row) {
      const set = COLUMNS[table].map((f) => snake(String(f))).filter((c) => c !== "id");
      const update = [...set, "updated_at"].map((c) => `${c} = excluded.${c}`).join(", ");
      return insert(table, row, `UPDATE SET ${update}, deleted = 0`);
    },
    // 수정 시각이 0이라, 다른 기기에서 먼저 만들어 고치거나 지운 것이 있으면 언제나 그쪽이 이긴다.
    insertIfAbsent: (table, row) => insert(table, row, "NOTHING", 0),
    async remove(table, id) {
      await db.execute(`UPDATE ledger_${table} SET deleted = 1, updated_at = $1 WHERE id = $2`, [now(), id]);
    },
  };
}
