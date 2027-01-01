import type { LedgerData, LedgerRepository, Tx } from "@/data/ledger";
import { uuidFrom } from "@/lib/uuid";
import { type CreditCard, isCredit, occurrences, statements } from "./calc";

/** 같은 이름이면 같은 id. 두 기기가 오프라인에서 같은 반복 내역을 각자 만들어도 동기화하면 한 건이 된다. */
export const stableId = (name: string) => uuidFrom(`ledger:${name}`);

export const emptyTx = (): Omit<Tx, "id" | "date" | "amount" | "type"> => ({
  accountId: null,
  toAccountId: null,
  categoryId: null,
  payee: "",
  memo: "",
  tags: [],
  installments: 1,
  installmentsPaid: null,
  excluded: false,
  recurringId: null,
  statement: null,
  confirmed: false,
  createdAt: Date.now(),
});

export async function cardPayment(card: CreditCard, closing: string, date: string, amount: number): Promise<Tx> {
  return {
    ...emptyTx(),
    id: await stableId(`payment:${card.id}:${closing}`),
    type: "transfer",
    date,
    amount,
    accountId: card.payAccountId,
    toAccountId: card.id,
    payee: `${card.name} 결제`,
    statement: closing,
  };
}

/** 날짜가 된 반복 내역과 카드 대금 자동 납부를 만든다. 만든 것이 있으면 true. */
export async function autopost(repo: LedgerRepository, data: LedgerData, now: string): Promise<boolean> {
  let changed = false;
  const posted: Tx[] = [];
  for (const rule of data.recurring) {
    if (!rule.active) continue;
    const dates = occurrences(rule, rule.postedThrough, now);
    if (dates.length === 0) continue;
    for (const date of dates) {
      const tx: Tx = {
        ...emptyTx(),
        id: await stableId(`recurring:${rule.id}:${date}`),
        type: rule.type,
        date,
        amount: rule.amount,
        accountId: rule.accountId,
        toAccountId: rule.toAccountId,
        categoryId: rule.categoryId,
        payee: rule.payee,
        memo: rule.memo,
        recurringId: rule.id,
      };
      await repo.insertIfAbsent("transactions", tx);
      posted.push(tx);
    }
    await repo.save("recurring", { ...rule, postedThrough: now });
    changed = true;
  }

  const known = new Set(data.transactions.map((t) => t.id));
  const txs = [...data.transactions, ...posted.filter((t) => !known.has(t.id))];
  for (const card of data.accounts) {
    if (!isCredit(card) || card.archived || !card.autoPay || !card.payAccountId) continue;
    for (const s of statements(card, txs).values()) {
      if (s.due > now || s.due < card.openedOn || s.total <= s.paid) continue;
      const payment = await cardPayment(card, s.closing, s.due, s.total - s.paid);
      // 납부한 뒤 뒤늦게 적은 사용액은 카드 화면에서 직접 더하게 둔다.
      if (known.has(payment.id)) continue;
      await repo.insertIfAbsent("transactions", payment);
      changed = true;
    }
  }
  return changed;
}
