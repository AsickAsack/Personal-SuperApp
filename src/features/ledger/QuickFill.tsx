import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import type { Tx } from "@/data/ledger";
import { addDays } from "./dates";
import { compact } from "@/lib/money";
import { CategoryIcon } from "./icons";
import { useLedger } from "./store";

const STEPS = [1_000, 5_000, 10_000, 50_000];

/** 숫자 자판에서 금액을 빨리 채우는 단추. 누를 때마다 더한다. */
export function AmountSteps({ value, onChange }: { value: number | null; onChange: (value: number) => void }) {
  return (
    <div className="flex gap-1.5">
      {STEPS.map((step) => (
        // 자판이 내려가지 않게 금액 칸의 초점을 빼앗지 않는다.
        <Button key={step} type="button" variant="secondary" size="sm" className="flex-1 px-0 tabular-nums" onPointerDown={(e) => e.preventDefault()} onClick={() => onChange((value ?? 0) + step)}>
          +{step < 10_000 ? `${step / 1_000}천` : compact(step)}
        </Button>
      ))}
    </div>
  );
}

type Filled = Pick<Tx, "payee" | "accountId" | "toAccountId" | "categoryId">;

/** 최근 석 달에 자주 적은 것. 직접 적는 카드나 현금은 늘 같은 곳에서 쓰는 일이 많다. */
export function frequent(transactions: Tx[], type: Tx["type"], now: string, limit = 6): Filled[] {
  const seen = new Map<string, { pick: Filled; count: number; last: string }>();
  for (const t of transactions) {
    if (t.type !== type || t.recurringId || t.statement || t.installmentsPaid || !t.payee || t.amount < 0 || t.date < addDays(now, -90) || t.date > now) continue;
    const key = [t.payee, t.accountId, t.toAccountId].join("\n");
    const known = seen.get(key);
    const newer = !known || t.date >= known.last;
    seen.set(key, {
      pick: newer ? { payee: t.payee, accountId: t.accountId, toAccountId: t.toAccountId, categoryId: t.categoryId } : known.pick,
      count: (known?.count ?? 0) + 1,
      last: newer ? t.date : known.last,
    });
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).slice(0, limit).map((s) => s.pick);
}

export function FrequentPicks({ type, onPick }: { type: Tx["type"]; onPick: (pick: Filled) => void }) {
  const { data, accounts, categories, now } = useLedger();
  const picks = useMemo(
    () => frequent(data.transactions.filter((t) => accounts.get(t.accountId ?? "")?.archived === false), type, now),
    [data.transactions, accounts, type, now],
  );
  if (picks.length === 0) return null;
  return (
    <div role="group" aria-label="자주 적는 내역" className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none]">
      {picks.map((p) => (
        <Button
          key={`${p.payee}/${p.accountId}/${p.toAccountId}`}
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => onPick({ ...p, categoryId: categories.has(p.categoryId ?? "") ? p.categoryId : null })}
        >
          <CategoryIcon id={p.categoryId} className="text-muted-foreground" />
          {p.payee}
          <span className="text-xs text-muted-foreground">{accounts.get(p.accountId!)?.name}</span>
        </Button>
      ))}
    </div>
  );
}
