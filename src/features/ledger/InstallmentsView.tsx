import { Plus } from "lucide-react";
import { useMemo } from "react";
import { PageHeader } from "@/app/PageHeader";
import { Button } from "@/components/ui/button";
import { type InstallmentPlan, installmentPlans, isCredit } from "./calc";
import { BarChart } from "./charts";
import { addMonths, fullDate, monthLabel, monthOf, shortDate } from "./dates";
import { won } from "@/lib/money";
import { CategoryIcon } from "./icons";
import { Body, Empty, Meter, Section } from "./parts";
import { useLedger, visibleAccounts } from "./store";

/** 달마다 나갈 할부금. 첫 달은 가장 이른 결제가 있는 달이다. */
export function installmentSchedule(plans: InstallmentPlan[], limit = 12) {
  const sums = new Map<string, number>();
  for (const p of plans) for (const r of p.rest) sums.set(monthOf(r.due), (sums.get(monthOf(r.due)) ?? 0) + r.amount);
  const months = [...sums.keys()].sort();
  if (months.length === 0) return [];
  const out: { month: string; amount: number }[] = [];
  for (let m = months[0]; m <= months[months.length - 1] && out.length < limit; m = addMonths(m, 1)) out.push({ month: m, amount: sums.get(m) ?? 0 });
  return out;
}

export function InstallmentsView() {
  const { data, now, editTx } = useLedger();
  const plans = useMemo(() => installmentPlans(data, now), [data, now]);
  const active = plans.filter((p) => p.rest.length > 0);
  const done = plans.filter((p) => p.rest.length === 0).reverse();
  const schedule = installmentSchedule(active);
  const card = visibleAccounts(data).find(isCredit);

  return (
    <>
      <PageHeader
        title="할부"
        actions={
          <div className="flex gap-1.5">
            {card && (
              <Button variant="ghost" size="sm" onClick={() => editTx({ type: "expense", accountId: card.id, installments: 3 })}>
                새로 산 할부
              </Button>
            )}
            <Button size="sm" onClick={() => editTx({ installmentsPaid: 0 })}>
              <Plus /> 쓰던 할부 등록
            </Button>
          </div>
        }
      />
      <Body className="max-w-3xl">
        {plans.length === 0 ? (
          <Empty>갚고 있는 카드 할부를 남은 횟수와 금액만으로 등록할 수 있습니다. 앞으로 카드로 결제하는 할부도 여기에 모입니다.</Empty>
        ) : (
          <div className="flex flex-col gap-10">
            <section>
              <p className="text-sm text-muted-foreground">앞으로 낼 할부금</p>
              <p className="mt-1 text-4xl font-semibold tracking-tight">
                {won(active.reduce((s, p) => s + p.left, 0))}
                <span className="ml-1 text-xl font-medium">원</span>
              </p>
              {schedule.length > 0 && (
                <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
                  {Number(schedule[0].month.slice(5))}월에 {won(schedule[0].amount)}원이 나가고, {fullDate(active[active.length - 1].end, now)}에 모두 끝납니다.
                </p>
              )}
              {schedule.length > 1 && (
                <div className="mt-4">
                  <BarChart
                    series={[{ name: "할부금", color: "var(--chart-1)", values: schedule.map((s) => s.amount) }]}
                    labels={schedule.map((s) => `${Number(s.month.slice(5))}월`)}
                    titles={schedule.map((s) => monthLabel(s.month))}
                    summary="달마다 나갈 할부금"
                    height={180}
                  />
                </div>
              )}
            </section>
            {active.length > 0 && (
              <Section title={`갚는 중 ${active.length}건`}>
                <Plans plans={active} />
              </Section>
            )}
            {done.length > 0 && (
              <Section title={`다 갚음 ${done.length}건`}>
                <Plans plans={done} />
              </Section>
            )}
          </div>
        )}
      </Body>
    </>
  );
}

export function Plans({ plans }: { plans: InstallmentPlan[] }) {
  const { now, editTx } = useLedger();
  return (
    <ul className="divide-y border-y">
      {plans.map((p) => (
        <li key={p.tx.id}>
          <button type="button" onClick={() => editTx(p.tx)} className="flex w-full items-center gap-3 rounded-md px-2 py-3 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
            <CategoryIcon id={p.tx.categoryId} className="text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium">{p.tx.payee || "이름 없음"}</span>
                <span className="shrink-0 tabular-nums">{p.rest.length > 0 ? `${won(p.left)}원 남음` : `${won(p.tx.amount)}원`}</span>
              </span>
              <Meter plain label={`${p.tx.payee || "할부"} 낸 횟수`} value={p.paid} max={p.total} className="my-2" />
              <span className="flex justify-between gap-3 text-xs text-muted-foreground tabular-nums">
                <span className="truncate">
                  {p.total}개월 중 {p.paid}번 냄, {p.card.name}
                </span>
                <span className="shrink-0">{p.rest.length > 0 ? `${shortDate(p.rest[0].due)}에 ${won(p.rest[0].amount)}원` : `${fullDate(p.end, now)}에 끝남`}</span>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
