import { useState } from "react";
import { ignoreComposingEnter, MoneyInput } from "@/components/form";
import { Button } from "@/components/ui/button";
import type { Tx } from "@/data/ledger";
import { confirmedAmounts } from "./calc";
import { shortDate } from "./dates";
import { won } from "@/lib/money";
import { TxIcon } from "./icons";
import { useLedger } from "./store";

/** 금액이 매번 다른 고정 내역 가운데 실제 금액을 아직 넣지 않은 것. 오래된 것부터 한 줄씩 묻는다. 없으면 아무것도 그리지 않는다. */
export function ConfirmAmounts() {
  const { data, pending } = useLedger();
  const txs = data.transactions.filter((t) => pending.has(t.id)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  if (txs.length === 0) return null;
  return (
    <section className="rounded-xl border border-primary/40 bg-primary/5 p-4">
      <h2 className="text-sm font-semibold">실제 금액을 넣어 주세요</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">날짜가 되어 예상 금액으로 적어 둔 내역입니다. 예상과 같으면 바로 확인을 누르세요.</p>
      <ul className="mt-2 divide-y">
        {txs.map((tx) => (
          <Row key={tx.id} tx={tx} />
        ))}
      </ul>
    </section>
  );
}

function Row({ tx }: { tx: Tx }) {
  const { data, save } = useLedger();
  const [amount, setAmount] = useState<number | null>(tx.amount);
  const [last] = confirmedAmounts(data.transactions, tx.recurringId!, 1);
  const name = tx.payee || "이름 없음";
  return (
    <li>
      <form
        className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5"
        onKeyDown={ignoreComposingEnter}
        onSubmit={(e) => {
          e.preventDefault();
          if (amount && amount > 0) void save("transactions", { ...tx, amount, confirmed: true });
        }}
      >
        <TxIcon tx={tx} className="text-muted-foreground" />
        <span className="min-w-32 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block text-xs text-muted-foreground tabular-nums">
            {shortDate(tx.date)}, {last ? `지난번 ${won(last)}원` : `예상 ${won(tx.amount)}원`}
          </span>
        </span>
        <span className="flex gap-2 max-sm:w-full">
          <MoneyInput aria-label={`${name} 실제 금액`} value={amount} onChange={setAmount} onFocus={(e) => e.target.select()} className="bg-background sm:w-32" />
          <Button type="submit" size="sm" variant="outline" className="h-8 touch:h-9" disabled={!amount || amount <= 0} aria-label={`${name} 금액 확인`}>
            확인
          </Button>
        </span>
      </form>
    </li>
  );
}
