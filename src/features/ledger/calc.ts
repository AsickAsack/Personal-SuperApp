import type { Account, Category, LedgerData, Recurring, Tx } from "@/data/ledger";
import { addDays, addMonths, dateIn, dayOf, daysBetween, daysIn, monthOf } from "./dates";

type Accounts = Map<string, Account>;
export const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));

export const isDebt = (a: Account) => a.kind === "credit" || a.kind === "loan";
export const isCard = (a: Account) => a.kind === "credit" || a.kind === "debit";

/** 체크카드는 잔액이 없고 연결 계좌에서 바로 빠져나간다. */
function settle(id: string | null, accounts: Accounts): string | null {
  const account = id ? accounts.get(id) : undefined;
  return account?.kind === "debit" && account.payAccountId ? account.payAccountId : id;
}

export function effects(tx: Tx, accounts: Accounts): [string, number][] {
  const from = settle(tx.accountId, accounts);
  const to = settle(tx.toAccountId, accounts);
  const out: [string, number][] = [];
  if (from) out.push([from, tx.type === "income" || tx.type === "adjust" ? tx.amount : -tx.amount]);
  if (tx.type === "transfer" && to) out.push([to, tx.amount]);
  // 등록할 때 적은 잔액에 이미 들어 있는, 기준일 전의 내역은 빼야 두 번 세지 않는다.
  return out.filter(([id]) => tx.date >= (accounts.get(id)?.openedOn ?? ""));
}

export function balancesAt(data: LedgerData, date: string): Map<string, number> {
  const accounts = byId(data.accounts);
  const balances = new Map(data.accounts.map((a) => [a.id, a.openingBalance]));
  for (const tx of data.transactions) {
    if (tx.date > date) continue;
    for (const [id, delta] of effects(tx, accounts)) balances.set(id, (balances.get(id) ?? 0) + delta);
  }
  return balances;
}

export interface NetWorth {
  assets: number;
  debts: number;
  net: number;
}

/** 순자산에 넣기로 한 계좌만 더한다. 마이너스 통장은 빚으로, 더 낸 카드값은 자산으로 센다. */
export function netWorth(data: LedgerData, balances: Map<string, number>): NetWorth {
  let assets = 0;
  let debts = 0;
  for (const a of data.accounts) {
    if (!a.inTotal) continue;
    const balance = balances.get(a.id) ?? 0;
    if (balance >= 0) assets += balance;
    else debts -= balance;
  }
  return { assets, debts, net: assets - debts };
}

/** 월말 순자산. 이번 달은 오늘까지. 계좌를 등록하기 전 달은 값이 없으므로 뺀다. */
export function netWorthSeries(data: LedgerData, until: string, months: number) {
  const first = data.accounts.reduce((min, a) => (a.openedOn < min ? a.openedOn : min), until);
  const out: ({ month: string } & NetWorth)[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const month = addMonths(monthOf(until), -i);
    if (month < monthOf(first)) continue;
    const end = dateIn(month, 31);
    out.push({ month, ...netWorth(data, balancesAt(data, end < until ? end : until)) });
  }
  return out;
}

/** 순자산의 흐름. 적기 시작한 지 두 달이 안 되면 하루씩, 그 뒤로는 월말마다. */
export function netWorthTrend(data: LedgerData, now: string): { daily: boolean; points: { at: string; net: number }[] } {
  const first = data.accounts.reduce((min, a) => (a.inTotal && a.openedOn < min ? a.openedOn : min), now);
  const days = daysBetween(first, now);
  if (days >= 60) return { daily: false, points: netWorthSeries(data, now, 12).map((s) => ({ at: s.month, net: s.net })) };
  const points = Array.from({ length: days + 1 }, (_, i) => {
    const at = addDays(first, i);
    return { at, net: netWorth(data, balancesAt(data, at)).net };
  });
  return { daily: true, points };
}

// ── 통계 ─────────────────────────────────────────

export const counts = (tx: Tx) => !tx.excluded && (tx.type === "expense" || tx.type === "income");
export const inRange = (txs: Tx[], from: string, to: string) => txs.filter((t) => t.date >= from && t.date <= to);
export const inMonth = (txs: Tx[], month: string) => txs.filter((t) => t.date.startsWith(month));

export function totals(txs: Tx[]) {
  let income = 0;
  let expense = 0;
  for (const tx of txs) {
    if (!counts(tx)) continue;
    if (tx.type === "income") income += tx.amount;
    else expense += tx.amount;
  }
  return { income, expense, net: income - expense };
}

export interface CategorySum {
  /** 최상위 분류 id. 분류가 없거나 지워졌으면 null */
  id: string | null;
  amount: number;
  count: number;
  children: Map<string, number>;
}

export function rootCategory(id: string | null, categories: Map<string, Category>): string | null {
  const category = id ? categories.get(id) : undefined;
  if (!category) return null;
  return category.parentId && categories.has(category.parentId) ? category.parentId : category.id;
}

export function sumByCategory(txs: Tx[], kind: "expense" | "income", categories: Map<string, Category>): CategorySum[] {
  const sums = new Map<string | null, CategorySum>();
  for (const tx of txs) {
    if (!counts(tx) || tx.type !== kind) continue;
    const id = rootCategory(tx.categoryId, categories);
    let sum = sums.get(id);
    if (!sum) sums.set(id, (sum = { id, amount: 0, count: 0, children: new Map() }));
    sum.amount += tx.amount;
    sum.count += 1;
    if (id && tx.categoryId !== id) {
      sum.children.set(tx.categoryId!, (sum.children.get(tx.categoryId!) ?? 0) + tx.amount);
    }
  }
  return [...sums.values()].sort((a, b) => b.amount - a.amount);
}

export function sumByPayee(txs: Tx[], kind: "expense" | "income") {
  const sums = new Map<string, { payee: string; amount: number; count: number }>();
  for (const tx of txs) {
    if (!counts(tx) || tx.type !== kind || !tx.payee) continue;
    const sum = sums.get(tx.payee) ?? { payee: tx.payee, amount: 0, count: 0 };
    sum.amount += tx.amount;
    sum.count += 1;
    sums.set(tx.payee, sum);
  }
  return [...sums.values()].sort((a, b) => b.amount - a.amount);
}

/** 1일부터 그날까지 쓴 돈의 누계 */
export function cumulativeExpense(txs: Tx[], month: string, lastDay = daysIn(month)): number[] {
  const out = new Array<number>(lastDay).fill(0);
  for (const tx of inMonth(txs, month)) {
    const day = dayOf(tx.date);
    if (counts(tx) && tx.type === "expense" && day <= lastDay) out[day - 1] += tx.amount;
  }
  for (let i = 1; i < lastDay; i++) out[i] += out[i - 1];
  return out;
}

/** 그 달에 적용되는 예산. 키 null은 전체 예산. */
export function budgetsFor(data: LedgerData, month: string): Map<string | null, number> {
  const latest = new Map<string | null, { startMonth: string; amount: number }>();
  for (const b of data.budgets) {
    if (b.startMonth > month) continue;
    const known = latest.get(b.categoryId);
    if (!known || known.startMonth < b.startMonth) latest.set(b.categoryId, b);
  }
  return new Map([...latest].filter(([, b]) => b.amount > 0).map(([id, b]) => [id, b.amount]));
}

// ── 신용카드 ───────────────────────────────────────

export type CreditCard = Account & { closingDay: number; payDay: number };
export const isCredit = (a: Account | undefined): a is CreditCard =>
  a?.kind === "credit" && a.closingDay !== null && a.payDay !== null;

/** 그날 쓴 돈이 들어가는 청구서의 마감 월 */
export const closingMonth = (card: CreditCard, date: string) =>
  date <= dateIn(monthOf(date), card.closingDay) ? monthOf(date) : addMonths(monthOf(date), 1);

/** 결제일이 마감일보다 뒤면 같은 달, 아니면 다음 달에 빠져나간다. */
export const dueDate = (card: CreditCard, closing: string) =>
  dateIn(card.payDay > card.closingDay ? closing : addMonths(closing, 1), card.payDay);

/** 결제일이 그날이거나 그 뒤인 가장 이른 청구서 */
export function nextStatement(card: CreditCard, date: string): string {
  let closing = addMonths(monthOf(date), -2);
  while (dueDate(card, closing) < date) closing = addMonths(closing, 1);
  return closing;
}

export interface StatementLine {
  /** 등록 전 사용액이면 null */
  tx: Tx | null;
  amount: number;
  /** 할부 회차 */
  part: number;
}
export interface Statement {
  closing: string;
  from: string;
  to: string;
  due: string;
  lines: StatementLine[];
  total: number;
  paid: number;
}

/** 할부 원금을 나눈다. 나누어떨어지지 않는 돈은 첫 회차에 넣는다. */
export function splitInstallments(amount: number, n: number): number[] {
  const base = Math.trunc(amount / n);
  return Array.from({ length: n }, (_, i) => (i === 0 ? amount - base * (n - 1) : base));
}

export function statements(card: CreditCard, txs: Tx[]): Map<string, Statement> {
  const out = new Map<string, Statement>();
  const at = (closing: string) => {
    let s = out.get(closing);
    if (!s) {
      const from = cycleStart(card, closing);
      const to = dateIn(closing, card.closingDay);
      out.set(closing, (s = { closing, from, to, due: dueDate(card, closing), lines: [], total: 0, paid: 0 }));
    }
    return s;
  };
  const add = (closing: string, line: StatementLine) => {
    const s = at(closing);
    s.lines.push(line);
    s.total += line.amount;
  };

  if (card.openingBalance !== 0) {
    add(nextStatement(card, card.openedOn), { tx: null, amount: -card.openingBalance, part: 1 });
  }
  for (const tx of txs) {
    if (tx.date < card.openedOn) continue;
    if (tx.accountId === card.id) {
      const amount = tx.type === "income" || tx.type === "adjust" ? -tx.amount : tx.amount;
      const first = closingMonth(card, tx.date);
      splitInstallments(amount, Math.max(1, tx.installments)).forEach((part, i) =>
        add(addMonths(first, i), { tx, amount: part, part: i + 1 }),
      );
    } else if (tx.toAccountId === card.id && tx.type === "transfer") {
      at(tx.statement ?? nextStatement(card, tx.date)).paid += tx.amount;
    }
  }
  for (const s of out.values()) s.lines.sort((a, b) => (b.tx?.date ?? "").localeCompare(a.tx?.date ?? ""));
  return out;
}

/** 청구서 이용기간의 첫날 */
export const cycleStart = (card: CreditCard, closing: string) => addDays(dateIn(addMonths(closing, -1), card.closingDay), 1);

export interface InstallmentPlan {
  tx: Tx;
  card: CreditCard;
  /** 지금까지 낸 횟수. 앱에 적기 전에 낸 것도 센다. */
  paid: number;
  total: number;
  /** 아직 내지 않은 회차. 비어 있으면 다 갚았다. */
  rest: { due: string; amount: number }[];
  left: number;
  /** 마지막 결제일 */
  end: string;
}

/** 카드 할부마다 몇 번 냈고 얼마가 남았는지. 결제일이 된 회차는 낸 것으로 본다. 곧 끝나는 것이 앞에 온다. */
export function installmentPlans(data: LedgerData, now: string): InstallmentPlan[] {
  const accounts = byId(data.accounts);
  const out: InstallmentPlan[] = [];
  for (const tx of data.transactions) {
    const card = accounts.get(tx.accountId ?? "");
    if (!isCredit(card) || tx.type !== "expense" || tx.amount <= 0 || tx.date < card.openedOn) continue;
    if (tx.installments < 2 && tx.installmentsPaid === null) continue;
    const first = closingMonth(card, tx.date);
    const parts = splitInstallments(tx.amount, Math.max(1, tx.installments)).map((amount, i) => ({ due: dueDate(card, addMonths(first, i)), amount }));
    const rest = parts.filter((p) => p.due > now);
    const before = tx.installmentsPaid ?? 0;
    out.push({
      tx, card, rest, total: before + parts.length, paid: before + parts.length - rest.length,
      left: rest.reduce((s, p) => s + p.amount, 0), end: parts[parts.length - 1].due,
    });
  }
  return out.sort((a, b) => a.end.localeCompare(b.end) || a.tx.id.localeCompare(b.tx.id));
}

/**
 * 쓰던 할부를 적을 때 첫 결제로 고를 수 있는 청구서. 앞으로 결제할 것 가운데 이용기간이 시작된 것만이다.
 * 카드의 기준일 전 청구서는 등록할 때 적은 사용액에 이미 들어 있다. 적은 사용액도 내역도 없으면 기준일을 앞당길 수 있어 함께 고른다.
 */
export function carryChoices(card: CreditCard, txs: Tx[], now: string): string[] {
  const movable = card.openingBalance === 0 && !txs.some((t) => t.date < card.openedOn && (t.accountId === card.id || t.toAccountId === card.id));
  let closing = nextStatement(card, now);
  const opened = closingMonth(card, card.openedOn);
  if (!movable && closing < opened) closing = opened;
  // 오늘이 결제일이고 이미 낸 청구서에는 더하지 않는다.
  const s = statements(card, txs).get(closing);
  if (s && s.paid > 0 && s.paid >= s.total) closing = addMonths(closing, 1);
  const last = closingMonth(card, now);
  const out = [closing];
  while (out[out.length - 1] < last) out.push(addMonths(out[out.length - 1], 1));
  return out;
}

/** 카드 실적: 달력 월 기준 사용액. 전부터 갚던 할부는 새로 쓴 것이 아니다. */
export const cardUsage = (card: Account, txs: Tx[], month: string) =>
  inMonth(txs, month).reduce((sum, t) => (t.accountId === card.id && t.type === "expense" && t.installmentsPaid === null ? sum + t.amount : sum), 0);

// ── 반복 내역 ──────────────────────────────────────

/** after보다 뒤이고 until까지인 반복 날짜 */
export function occurrences(rule: Recurring, after: string | null, until: string): string[] {
  const end = rule.endDate && rule.endDate < until ? rule.endDate : until;
  const every = Math.max(1, rule.every);
  const out: string[] = [];
  for (let i = 0; ; i++) {
    const date =
      rule.freq === "week"
        ? addDays(rule.startDate, 7 * every * i)
        : dateIn(addMonths(monthOf(rule.startDate), every * i * (rule.freq === "year" ? 12 : 1)), dayOf(rule.startDate));
    if (date > end) return out;
    if (!after || date > after) out.push(date);
  }
}

/** 예상 금액으로 기록해 두고 아직 실제 금액을 확인하지 않은 내역인지 */
export const needsConfirm = (tx: Tx, rule: Recurring | undefined) => !tx.confirmed && !!rule?.variesFrom && tx.date >= rule.variesFrom;

/** 금액이 바뀌는 고정 내역에서 확인한 최근 금액. 새것이 앞에 온다. */
export const confirmedAmounts = (txs: Tx[], ruleId: string, limit = 3) =>
  txs.filter((t) => t.recurringId === ruleId && t.confirmed).sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit).map((t) => t.amount);

/** 한 달 평균 금액. 고정 지출 합계를 낼 때 쓴다. */
export function monthlyAmount(rule: Recurring): number {
  const perMonth = rule.freq === "week" ? 365.25 / 12 / 7 : rule.freq === "month" ? 1 : 1 / 12;
  return Math.round((rule.amount * perMonth) / Math.max(1, rule.every));
}

export type Upcoming =
  | { kind: "card"; date: string; amount: number; card: CreditCard; closing: string }
  | { kind: "recurring"; date: string; amount: number; rule: Recurring };

/** 오늘 다음 날부터 until까지 나가거나 들어올 돈. 이미 지난 미납 카드 대금도 포함한다. */
export function upcoming(data: LedgerData, now: string, until: string): Upcoming[] {
  const out: Upcoming[] = [];
  for (const card of data.accounts) {
    if (!isCredit(card) || card.archived) continue;
    for (const s of statements(card, data.transactions).values()) {
      const amount = s.total - s.paid;
      if (amount > 0 && s.due <= until && s.due >= card.openedOn) {
        out.push({ kind: "card", date: s.due, amount, card, closing: s.closing });
      }
    }
  }
  for (const rule of data.recurring) {
    if (!rule.active) continue;
    for (const date of occurrences(rule, now, until)) out.push({ kind: "recurring", date, amount: rule.amount, rule });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
