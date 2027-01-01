import { CreditCard, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { navigate } from "@/app/router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { budgetsFor, cumulativeExpense, inMonth, netWorth, sumByCategory, totals, upcoming } from "./calc";
import { LineChart, Legend } from "./charts";
import { addDays, addMonths, dayOf, daysBetween, daysIn, monthLabel, monthOf, shortDate } from "./dates";
import { signed, won } from "./format";
import { CategoryIcon, TxIcon } from "./icons";
import { Body, Empty, Meter, Section } from "./parts";
import { NO_FILTER, useLedger } from "./store";
import { newestFirst, TxRow } from "./TxList";

export function SummaryView() {
  const { data, categories, balances, month, now, setFilter } = useLedger();
  const current = month === monthOf(now);
  const lastDay = current ? dayOf(now) : month < monthOf(now) ? daysIn(month) : 0;
  const before = addMonths(month, -1);
  const txs = inMonth(data.transactions, month);
  const sum = totals(txs);
  const thisLine = cumulativeExpense(data.transactions, month).slice(0, lastDay);
  const lastLine = cumulativeExpense(data.transactions, before);
  const hasLast = lastLine[lastLine.length - 1] !== 0;
  const gap = (thisLine[lastDay - 1] ?? 0) - (lastLine[Math.min(lastDay, lastLine.length) - 1] ?? 0);
  const byCategory = sumByCategory(txs, "expense", categories);
  const top = byCategory[0]?.amount ?? 0;
  const budget = budgetsFor(data, month).get(null);
  const worth = netWorth(data, balances);
  const coming = upcoming(data, now, addDays(now, 31));
  const out = coming.filter((u) => u.kind === "card" || u.rule.type === "expense").reduce((s, u) => s + u.amount, 0);
  const days = Math.max(daysIn(month), daysIn(before));
  const series = [
    { name: `${Number(month.slice(5))}월`, color: "var(--chart-1)", values: thisLine },
    ...(hasLast ? [{ name: `${Number(before.slice(5))}월`, color: "var(--tag-gray)", values: lastLine, quiet: true }] : []),
  ];

  return (
    <Body>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-10">
          <section>
            <p className="text-sm text-muted-foreground">{monthLabel(month)}에 쓴 돈</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight">
              {won(sum.expense)}
              <span className="ml-1 text-xl font-medium">원</span>
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {hasLast && lastDay > 0
                ? gap === 0
                  ? "지난달 이맘때와 같습니다."
                  : `지난달 ${current ? "이맘때" : "전체"}보다 ${won(Math.abs(gap))}원 ${gap > 0 ? "더 썼습니다." : "덜 썼습니다."}`
                : "하루하루 쌓인 지출입니다."}
            </p>
            <div className="mt-4 flex justify-end">{series.length > 1 && <Legend series={series} />}</div>
            <LineChart
              series={series}
              labels={Array.from({ length: days }, (_, i) => `${i + 1}일`)}
              summary={`${monthLabel(month)} 지출 누계`}
              reference={budget ? { value: budget, name: "예산" } : undefined}
              height={210}
            />
          </section>

          <Section title="어디에 썼나" aside={<Button variant="ghost" size="sm" onClick={() => navigate("ledger", "stats")}>통계 보기</Button>}>
            {byCategory.length === 0 ? (
              <Empty>이 달에는 지출이 없습니다.</Empty>
            ) : (
              <ul className="flex flex-col">
                {byCategory.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setFilter({ ...NO_FILTER, type: "expense", categoryId: c.id ?? "none" });
                        navigate("ledger", "list");
                      }}
                      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <CategoryIcon id={c.id} className="text-muted-foreground" />
                      <span className="w-24 shrink-0 truncate text-left">{categories.get(c.id ?? "")?.name ?? "미분류"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block h-2 animate-grow rounded-r-[4px] transition-[width] duration-300 ease-soft" style={{ width: `${Math.max(0, (c.amount / top) * 100)}%`, background: "var(--chart-1)" }} />
                      </span>
                      <span className="w-24 shrink-0 text-right tabular-nums">{won(c.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="최근 내역" aside={<Button variant="ghost" size="sm" onClick={() => navigate("ledger", "list")}>모두 보기</Button>}>
            <div className="-mx-2">
              {[...txs].filter((t) => t.date <= now || !current).sort(newestFirst).slice(0, 6).map((t) => (
                <TxRow key={t.id} tx={t} showDate />
              ))}
            </div>
            {txs.length === 0 && <Empty>아직 내역이 없습니다.</Empty>}
          </Section>
        </div>

        <aside className="flex flex-col gap-8 lg:border-l lg:pl-8">
          <Figures
            rows={[
              ["수입", <span className="text-positive">{signed(sum.income)}</span>],
              ["지출", won(sum.expense)],
              ["남은 돈", signed(sum.net)],
            ]}
          />
          {budget ? (
            <Section title="이번 달 예산" aside={<Button variant="ghost" size="sm" onClick={() => navigate("ledger", "budget")}>예산 보기</Button>}>
              <Meter label="예산 사용" value={sum.expense} max={budget} mark={current ? dayOf(now) / daysIn(month) : undefined} />
              <p className="mt-2 text-sm text-muted-foreground tabular-nums">
                {sum.expense > budget ? `${won(sum.expense - budget)}원 넘었습니다.` : `${won(budget)}원 중 ${won(budget - sum.expense)}원 남았습니다.`}
              </p>
            </Section>
          ) : (
            <Section title="예산">
              <Empty action={<Button variant="outline" size="sm" onClick={() => navigate("ledger", "budget")}>예산 정하기</Button>}>한 달 예산을 정하면 하루에 얼마까지 쓸 수 있는지 보여줍니다.</Empty>
            </Section>
          )}
          <Section title="다가오는 결제" aside={out > 0 && <span className="tabular-nums">{won(out)}원</span>}>
            {coming.length === 0 ? (
              <Empty action={<Button variant="outline" size="sm" onClick={() => navigate("ledger", "recurring")}><Plus /> 고정 내역</Button>}>한 달 안에 예정된 결제가 없습니다.</Empty>
            ) : (
              <ul className="flex flex-col gap-3 text-sm">
                {coming.slice(0, 7).map((u, i) => {
                  const left = daysBetween(now, u.date);
                  return (
                    <li key={i} className="flex items-center gap-2.5">
                      {u.kind === "card" ? <CreditCard className="size-4 shrink-0 text-muted-foreground" /> : <TxIcon tx={u.rule} className="text-muted-foreground" />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{u.kind === "card" ? u.card.name : u.rule.payee}</span>
                        <span className={cn("block text-xs text-muted-foreground", left < 0 && "text-negative")}>
                          {shortDate(u.date)}, {left < 0 ? "결제일 지남" : left === 0 ? "오늘" : `${left}일 뒤`}
                        </span>
                      </span>
                      <span className={cn("tabular-nums", u.kind === "recurring" && u.rule.type === "income" && "text-positive")}>
                        {u.kind === "recurring" && u.rule.type === "income" ? signed(u.amount) : won(u.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
          <Section title="순자산" aside={<Button variant="ghost" size="sm" onClick={() => navigate("ledger", "assets")}>자산 보기</Button>}>
            <Figures rows={[["자산", won(worth.assets)], ["빚", won(-worth.debts)], ["순자산", won(worth.net)]]} />
          </Section>
        </aside>
      </div>
    </Body>
  );
}

/** 더하고 빼서 마지막 줄이 되는 짧은 계산표 */
export function Figures({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="flex flex-col gap-1.5 text-sm">
      {rows.map(([label, value], i) => (
        <div key={label} className={cn("flex justify-between", i === rows.length - 1 && "mt-1 border-t pt-2 font-semibold")}>
          <dt className={cn(i < rows.length - 1 && "text-muted-foreground")}>{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
