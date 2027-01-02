import { CreditCard, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { inMonth, upcoming } from "./calc";
import { addDays, dateIn, dateLabel, dayOf, daysIn, monthOf, WEEKDAYS, weekday } from "./dates";
import { compact, signed, won } from "@/lib/money";
import { TxIcon } from "./icons";
import { Empty } from "./parts";
import { useLedger } from "./store";
import { newestFirst, TxRow } from "./TxList";

/** 달력. 날짜마다 쓴 돈과 들어온 돈, 앞으로 나갈 돈을 보여주고, 고른 날의 내역을 아래에 편다. */
export function CalendarView() {
  const { data, month, now, editTx } = useLedger();
  const [picked, setPicked] = useState(now);
  const selected = monthOf(picked) === month ? picked : dateIn(month, 1);

  const { days, coming } = useMemo(() => {
    const days = new Map<string, { income: number; expense: number }>();
    for (const t of inMonth(data.transactions, month)) {
      if (t.excluded || (t.type !== "income" && t.type !== "expense")) continue;
      const day = days.get(t.date) ?? { income: 0, expense: 0 };
      day[t.type] += t.amount;
      days.set(t.date, day);
    }
    return { days, coming: upcoming(data, now, dateIn(month, 31)).filter((u) => u.date > now && monthOf(u.date) === month) };
  }, [data, month, now]);

  const offset = weekday(dateIn(month, 1));
  const weeks = Math.ceil((offset + daysIn(month)) / 7);
  const txs = data.transactions.filter((t) => t.date === selected).sort(newestFirst);
  const due = coming.filter((u) => u.date === selected);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 pt-4 @3xl/main:px-8">
        <div className="grid grid-cols-7 pb-1.5 text-xs text-muted-foreground">
          {WEEKDAYS.map((d, i) => (
            <span key={d} className={cn("px-2", i === 0 && "text-negative")}>
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 overflow-hidden rounded-lg border bg-border [gap:1px]">
          {Array.from({ length: weeks * 7 }, (_, i) => {
            const date = addDays(dateIn(month, 1), i - offset);
            if (monthOf(date) !== month) return <div key={date} className="bg-sidebar" />;
            const day = days.get(date);
            const ahead = coming.filter((u) => u.date === date);
            return (
              <button
                key={date}
                type="button"
                aria-pressed={date === selected}
                aria-label={`${dateLabel(date)}${day ? `, 지출 ${won(day.expense)}원, 수입 ${won(day.income)}원` : ""}${ahead.length ? `, 예정 ${ahead.length}건` : ""}`}
                onClick={() => setPicked(date)}
                onDoubleClick={() => editTx({ date })}
                className={cn(
                  "flex h-20 min-w-0 flex-col items-stretch gap-0.5 bg-background p-1.5 @max-md/main:p-1 @max-md/main:text-[0.6875rem] text-left text-xs tabular-nums outline-none hover:bg-accent focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring",
                  date === selected && "bg-[color-mix(in_oklch,var(--primary)_9%,var(--background))] ring-1 ring-primary ring-inset",
                )}
              >
                <span className={cn("grid size-5 place-items-center rounded-full", weekday(date) === 0 && "text-negative", date === now && "bg-primary font-medium text-primary-foreground")}>{dayOf(date)}</span>
                {day && day.income !== 0 && <span className="truncate text-right text-positive">+{compact(day.income)}</span>}
                {day && day.expense !== 0 && <span className="truncate text-right">{compact(day.expense)}</span>}
                {ahead.length > 0 && <span className="truncate text-right text-muted-foreground"><span className="@max-2xl/main:hidden">예정 </span>{compact(ahead.reduce((s, u) => s + u.amount, 0))}</span>}
              </button>
            );
          })}
        </div>
        <div className="mt-5 mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">{dateLabel(selected)}</h2>
          <Button variant="outline" size="sm" onClick={() => editTx({ date: selected })}>
            <Plus /> 이 날에 추가
          </Button>
        </div>
        <div className="-mx-2 pb-12">
          {due.map((u, i) => (
            <div key={i} className="flex items-center gap-3 px-2 py-2 text-sm text-muted-foreground">
              {u.kind === "card" ? <CreditCard className="size-4" /> : <TxIcon tx={u.rule} />}
              <span className="flex-1 truncate">
                {u.kind === "card" ? `${u.card.name} 결제` : u.rule.payee} <span className="text-xs">예정</span>
              </span>
              <span className="tabular-nums">{u.kind === "recurring" && u.rule.type === "income" ? signed(u.amount) : won(u.amount)}</span>
            </div>
          ))}
          {txs.map((t) => (
            <TxRow key={t.id} tx={t} />
          ))}
          {txs.length + due.length === 0 && <div className="px-2"><Empty>이 날에는 내역이 없습니다.</Empty></div>}
        </div>
      </div>
    </div>
  );
}
