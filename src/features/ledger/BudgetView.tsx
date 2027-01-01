import { useState } from "react";
import { PageHeader } from "@/app/PageHeader";
import { MoneyInput } from "@/components/form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { stableId } from "./autopost";
import { budgetsFor, inMonth, sumByCategory, totals } from "./calc";
import { addMonths, dayOf, daysIn, monthOf } from "./dates";
import { won } from "@/lib/money";
import { CategoryIcon } from "./icons";
import { Body, Meter, MonthPicker, Section } from "./parts";
import { sortedCategories, useLedger } from "./store";

export function BudgetView() {
  const { data, categories, month, now, save } = useLedger();
  const budgets = budgetsFor(data, month);
  const spent = totals(inMonth(data.transactions, month)).expense;
  const sums = new Map(sumByCategory(inMonth(data.transactions, month), "expense", categories).map((c) => [c.id, c.amount]));
  const recent = new Map<string | null, number>();
  for (let i = 1; i <= 3; i++) {
    for (const c of sumByCategory(inMonth(data.transactions, addMonths(month, -i)), "expense", categories)) recent.set(c.id, (recent.get(c.id) ?? 0) + c.amount / 3);
  }
  const total = budgets.get(null);
  const current = month === monthOf(now);
  const leftDays = current ? daysIn(month) - dayOf(now) + 1 : 0;
  const assigned = [...budgets].reduce((s, [id, amount]) => (id && categories.has(id) ? s + amount : s), 0);

  // 이 달부터 적용한다. 지난달까지의 예산은 그대로 남는다.
  const change = async (categoryId: string | null, amount: number) =>
    save("budgets", { id: await stableId(`budget:${categoryId ?? "total"}:${month}`), categoryId, startMonth: month, amount });

  const rows = sortedCategories(data, "expense")
    .map((c) => ({ c, budget: budgets.get(c.id), spent: sums.get(c.id) ?? 0 }))
    .sort((a, b) => Number(b.budget !== undefined) - Number(a.budget !== undefined));

  return (
    <>
      <PageHeader title="예산">
        <MonthPicker />
      </PageHeader>
      <Body className="max-w-3xl">
        <section>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">{total === undefined ? "한 달 예산" : spent > total ? "예산을 넘긴 돈" : "남은 예산"}</p>
              <p className={cn("mt-1 text-3xl font-semibold tracking-tight whitespace-nowrap @sm/main:text-4xl", total !== undefined && spent > total && "text-negative")}>
                {total === undefined ? "정하지 않음" : won(Math.abs(total - spent))}
                {total !== undefined && <span className="ml-1 text-xl font-medium">원</span>}
              </p>
            </div>
            <Amount outline label="전체 예산" value={total} onSave={(v) => change(null, v)} />
          </div>
          {total !== undefined && (
            <>
              <Meter label="전체 예산 사용" value={spent} max={total} mark={current ? dayOf(now) / daysIn(month) : undefined} className="mt-5 h-2" />
              <p className="mt-3 text-sm text-muted-foreground tabular-nums">
                {won(total)}원 중 {won(spent)}원 썼습니다.
                {current && spent < total && (leftDays === 1 ? " 이번 달 마지막 날입니다." : ` 남은 ${leftDays}일 동안 하루 ${won(Math.floor((total - spent) / leftDays))}원씩 쓸 수 있습니다.`)}
              </p>
              {current && <p className="mt-1 text-xs text-muted-foreground">막대의 세로선은 오늘까지 지난 날짜의 비율입니다.</p>}
            </>
          )}
        </section>
        <Section title="분류별 예산" aside={assigned > 0 && <span className="tabular-nums">{total === undefined ? `합계 ${won(assigned)}원` : assigned > total ? `전체 예산보다 ${won(assigned - total)}원 많음` : `${won(total - assigned)}원 미배정`}</span>} className="mt-10">
          <ul className="divide-y border-y">
            {rows.map(({ c, budget, spent }) => {
              const average = Math.round((recent.get(c.id) ?? 0) / 1000) * 1000;
              return (
                <li key={c.id} className="flex items-center gap-3 px-2 py-2.5 text-sm">
                  <CategoryIcon id={c.id} className="text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span>{c.name}</span>
                      <span className={cn("text-xs text-muted-foreground tabular-nums", budget !== undefined && spent > budget && "font-medium text-negative")}>
                        {budget !== undefined
                          ? spent > budget
                            ? `${won(spent - budget)}원 초과`
                            : `${spent >= budget * 0.8 ? "주의, " : ""}${won(budget - spent)}원 남음`
                          : spent > 0
                            ? `${won(spent)}원 씀`
                            : ""}
                      </span>
                    </div>
                    {budget !== undefined && <Meter label={`${c.name} 예산 사용`} value={spent} max={budget} className="mt-2" />}
                  </div>
                  <Amount label={`${c.name} 예산`} value={budget} suggestion={average || undefined} onSave={(v) => change(c.id, v)} />
                </li>
              );
            })}
          </ul>
        </Section>
      </Body>
    </>
  );
}

/** 누르면 그 자리에서 고치는 예산 금액. 비우고 저장하면 예산을 없앤다. */
function Amount({ label, value, suggestion, outline, onSave }: { outline?: boolean; label: string; value?: number; suggestion?: number; onSave: (amount: number) => Promise<boolean> }) {
  const [draft, setDraft] = useState<number | null | undefined>(undefined);
  if (draft === undefined) {
    return (
      <Button variant={outline ? "outline" : "ghost"} size="sm" aria-label={`${label} 고치기`} className={cn("w-32 shrink-0 justify-end tabular-nums", value === undefined && "font-normal text-muted-foreground")} onClick={() => setDraft(value ?? suggestion ?? null)}>
        {value === undefined ? "예산 정하기" : `${won(value)}원`}
      </Button>
    );
  }
  const commit = async () => {
    setDraft(undefined);
    if ((draft ?? 0) !== (value ?? 0) && (draft ?? 0) >= 0) await onSave(draft ?? 0);
  };
  return (
    <form
      className="w-32 shrink-0"
      onSubmit={(e) => {
        e.preventDefault();
        void commit();
      }}
    >
      <MoneyInput
        autoFocus
        aria-label={label}
        value={draft}
        onChange={setDraft}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Escape") setDraft(undefined);
        }}
      />
      {value === undefined && suggestion !== undefined && <p className="mt-1 text-right text-xs text-muted-foreground">최근 석 달 평균</p>}
    </form>
  );
}
