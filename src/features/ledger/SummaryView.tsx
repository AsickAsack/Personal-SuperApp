import { CalendarClock, ChevronRight, CreditCard, Landmark, type LucideIcon, PiggyBank, Plus, Repeat } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { navigate } from "@/app/router";
import { Exit } from "@/components/motion";
import { Button } from "@/components/ui/button";
import type { Account, AccountKind } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { AccountDialog } from "./AccountDialog";
import { owedLabel } from "./AccountParts";
import { AssetLockOffer, AssetUnlock } from "./AssetLock";
import { budgetsFor, cumulativeExpense, inMonth, installmentPlans, isCredit, netWorth, netWorthTrend, sumByCategory, totals, upcoming } from "./calc";
import { BarChart, Donut, Legend, LineChart, type Share, StackedBar } from "./charts";
import { ConfirmAmounts } from "./ConfirmAmounts";
import { addDays, addMonths, dateIn, dayOf, daysBetween, daysIn, monthLabel, monthOf, shortDate } from "./dates";
import { compact, signed, won } from "@/lib/money";
import { ACCOUNT_KINDS, CategoryIcon, TxIcon } from "./icons";
import { Plans } from "./InstallmentsView";
import { Body, Empty, Meter } from "./parts";
import { NO_FILTER, sortedCategories, useLedger, visibleAccounts } from "./store";
import { WaitingAlerts } from "./LedgerBadge";
import { newestFirst, TxRow } from "./TxList";

const monthName = (month: string) => `${Number(month.slice(5))}월`;

export function SummaryView() {
  const { data, month, now, locked } = useLedger();
  const current = month === monthOf(now);
  const plans = useMemo(() => installmentPlans(data, now).filter((p) => p.rest.length > 0), [data, now]);
  return (
    <Body>
      <div className="flex flex-col gap-4">
        {current && <WaitingAlerts />}
        {current && <ConfirmAmounts />}
        <div className="grid gap-4 @xl/main:grid-cols-2">
          <Spending />
          {locked ? <LockedWorth /> : <Worth />}
          <ByCategory />
          <Flow />
          <Coming />
          {plans.length > 0 ? (
            <Panel title={`갚는 중인 할부 ${plans.length}건`} link={["할부 보기", "installments"]}>
              <div className="-my-1">
                <Plans plans={plans.slice(0, 4)} />
              </div>
            </Panel>
          ) : (
            <Setup />
          )}
        </div>
        {plans.length > 0 && <Setup wide />}
        <Recent />
      </div>
    </Body>
  );
}

function Panel({ title, link, children, className }: { title: ReactNode; link?: [label: string, view: string]; children: ReactNode; className?: string }) {
  return (
    <section className={cn("@container flex min-w-0 flex-col rounded-xl border bg-card p-4 @3xl/main:p-5", className)}>
      <div className="mb-1 flex h-8 items-center touch:h-9 justify-between gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        {link && (
          <Button variant="ghost" size="sm" className="-mr-2 text-muted-foreground" onClick={() => navigate("ledger", link[1])}>
            {link[0]}
          </Button>
        )}
      </div>
      {children}
    </section>
  );
}

const Big = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn("text-3xl font-semibold tracking-tight whitespace-nowrap @sm:text-4xl", className)}>
    {children}
    <span className="ml-1 text-lg font-medium">원</span>
  </p>
);

/** 이 달에 쓴 돈. 하루씩 쌓은 선에 지난달과 예산을 견주고, 남은 고정 지출까지 더한 이달 말 예상을 점선으로 잇는다. */
function Spending() {
  const { data, pending, month, now, editTx } = useLedger();
  const current = month === monthOf(now);
  const before = addMonths(month, -1);
  const length = daysIn(month);
  const lastDay = current ? dayOf(now) : month < monthOf(now) ? length : 0;
  const all = cumulativeExpense(data.transactions, month);
  const spent = all[all.length - 1];
  const line = all.slice(0, lastDay);
  const lastLine = cumulativeExpense(data.transactions, before);
  const hasLast = lastLine[lastLine.length - 1] !== 0;
  const gap = (line[lastDay - 1] ?? 0) - (lastLine[Math.min(lastDay, lastLine.length) - 1] ?? 0);
  const budget = budgetsFor(data, month).get(null);
  const guess = inMonth(data.transactions, month).reduce((s, t) => (pending.has(t.id) && t.type === "expense" && !t.excluded ? s + t.amount : s), 0);

  // 오늘까지 쓴 돈에, 미리 적어 둔 내역과 이달 안에 남은 고정 지출을 날짜대로 더한다.
  const coming = current ? upcoming(data, now, dateIn(month, 31)).flatMap((u) => (u.kind === "recurring" && u.rule.type === "expense" ? [u] : [])) : [];
  const ahead = all.map((v, i) => v + coming.reduce((s, u) => (dayOf(u.date) <= i + 1 ? s + u.amount : s), 0));
  const end = ahead[length - 1];
  const expecting = current && end > (line[lastDay - 1] ?? 0);

  const series = [
    { name: monthName(month), color: "var(--chart-1)", values: line },
    ...(expecting ? [{ name: "예정된 지출까지", color: "var(--chart-1)", values: ahead.map((v, i) => (i < lastDay - 1 ? undefined : v)), dashed: true }] : []),
    ...(hasLast ? [{ name: monthName(before), color: "var(--tag-gray)", values: lastLine, quiet: true }] : []),
  ];

  return (
    <Panel title={`${monthLabel(month)}에 쓴 돈`}>
      <Big>{won(spent)}</Big>
      <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
        {hasLast && lastDay > 0
          ? gap === 0
            ? "지난달 이맘때와 같습니다."
            : `지난달 ${current ? "이맘때" : "전체"}보다 ${won(Math.abs(gap))}원 ${gap > 0 ? "더 썼습니다." : "덜 썼습니다."}`
          : expecting
            ? `예정된 지출까지 더하면 이달 말 ${won(end)}원입니다.`
            : spent > 0
              ? "하루하루 쌓인 지출입니다."
              : "아직 적은 지출이 없습니다."}
      </p>
      {guess > 0 && <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">확인 전인 예상 금액 {won(guess)}원이 들어 있습니다.</p>}
      <div className="mt-auto pt-3">
        {spent === 0 && !hasLast && !expecting && !budget ? (
          <div className="flex h-[180px] flex-col items-center justify-center gap-3 rounded-lg bg-muted/60 px-4 text-center text-sm text-muted-foreground">
            첫 지출을 적으면 하루하루 쌓이는 그래프가 여기에 나옵니다.
            <Button size="sm" variant="outline" onClick={() => editTx({})}>
              <Plus /> 첫 지출 적기
            </Button>
          </div>
        ) : (
          <>
            {series.length > 1 && (
              <div className="mb-1 flex justify-end">
                <Legend series={series} />
              </div>
            )}
            <LineChart
              series={series}
              labels={Array.from({ length: Math.max(length, hasLast ? lastLine.length : 0) }, (_, i) => `${i + 1}일`)}
              summary={`${monthLabel(month)} 지출 누계`}
              reference={budget ? { value: budget, name: "예산" } : undefined}
              height={200}
            />
          </>
        )}
      </div>
    </Panel>
  );
}

const GROUP_COLORS: Record<string, string> = {
  "통장과 현금": "var(--chart-1)",
  "저축과 투자": "var(--chart-4)",
  "부동산과 기타 자산": "var(--chart-5)",
  카드: "var(--chart-2)",
  대출: "var(--chart-3)",
};

/** 순자산과 그 흐름, 무엇으로 이루어져 있는지 */
function Worth() {
  const { data, balances, now } = useLedger();
  const worth = netWorth(data, balances);
  const { daily, points } = useMemo(() => netWorthTrend(data, now), [data, now]);
  const from = points[daily ? 0 : points.length - 2];
  const change = points.length > 1 ? worth.net - from.net : 0;
  const moved = points.some((p) => p.net !== points[0].net);

  const sums = { assets: new Map<string, number>(), debts: new Map<string, number>() };
  for (const a of data.accounts) {
    const balance = balances.get(a.id) ?? 0;
    if (!a.inTotal || balance === 0) continue;
    const side = balance > 0 ? sums.assets : sums.debts;
    const group = ACCOUNT_KINDS[a.kind].group;
    side.set(group, (side.get(group) ?? 0) + Math.abs(balance));
  }
  const shares = (side: Map<string, number>): Share[] => Object.keys(GROUP_COLORS).flatMap((name) => (side.has(name) ? [{ name, amount: side.get(name)!, color: GROUP_COLORS[name] }] : []));
  const max = Math.max(worth.assets, worth.debts);

  return (
    <Panel title="순자산" link={["자산 보기", "assets"]}>
      <AssetLockOffer className="mt-1 mb-3" />
      <Big>{won(worth.net)}</Big>
      <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
        {change !== 0 ? (
          <>
            {daily ? `${shortDate(from.at)}보다` : "지난달 말보다"} <span className={change > 0 ? "text-positive" : "text-negative"}>{signed(change)}원</span>
          </>
        ) : (
          "가진 돈에서 갚을 돈을 뺀 금액입니다."
        )}
      </p>
      {moved && points.length > 1 && (
        <div className="mt-3">
          <LineChart
            fit
            series={[{ name: "순자산", color: "var(--chart-1)", values: points.map((p) => p.net) }]}
            labels={points.map((p) => (daily ? `${Number(p.at.slice(5, 7))}.${dayOf(p.at)}` : monthName(p.at)))}
            titles={points.map((p) => (daily ? shortDate(p.at) : monthLabel(p.at)))}
            summary={daily ? "날마다 순자산" : "월말 순자산"}
            height={130}
          />
        </div>
      )}
      {max > 0 && (
        <div className="flex flex-col gap-4 pt-4">
          {worth.assets > 0 && <Side title="가진 돈" total={worth.assets} shares={shares(sums.assets)} max={max} />}
          {worth.debts > 0 && <Side title="갚을 돈" total={worth.debts} shares={shares(sums.debts)} max={max} />}
        </div>
      )}
    </Panel>
  );
}

function LockedWorth() {
  return (
    <Panel title="순자산">
      <AssetUnlock className="m-auto py-6" />
    </Panel>
  );
}

function Side({ title, total, shares, max }: { title: string; total: number; shares: Share[]; max: number }) {
  return (
    <div>
      <p className="mb-1.5 flex justify-between text-sm">
        <span>{title}</span>
        <span className="font-medium tabular-nums">{won(total)}원</span>
      </p>
      <StackedBar shares={shares} max={max} summary={`${title} 구성`} />
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
        {shares.map((s) => (
          <li key={s.name} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: s.color }} />
            {s.name} {won(s.amount)}
          </li>
        ))}
      </ul>
    </div>
  );
}

const HUES = [1, 2, 3, 4, 5].map((n) => `var(--chart-${n})`);

/** 분류 순서로 색을 정해 달이 바뀌어도 되도록 같은 색을 쓴다. 함께 보이는 것끼리 겹치면 비어 있는 색으로 넘긴다. */
export function categoryColors(shown: string[], order: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const id of [...shown].sort((a, b) => order.indexOf(a) - order.indexOf(b))) {
    let at = Math.max(0, order.indexOf(id)) % HUES.length;
    while (used.has(HUES[at]) && used.size < HUES.length) at = (at + 1) % HUES.length;
    used.add(HUES[at]);
    out.set(id, HUES[at]);
  }
  return out;
}

function ByCategory() {
  const { data, categories, month, setFilter } = useLedger();
  const sums = sumByCategory(inMonth(data.transactions, month), "expense", categories).filter((c) => c.amount > 0);
  const top = sums.filter((c) => c.id !== null).slice(0, 5);
  const rest = sums.filter((c) => !top.includes(c));
  const total = sums.reduce((s, c) => s + c.amount, 0);
  const colors = categoryColors(top.map((c) => c.id!), sortedCategories(data, "expense").map((c) => c.id));
  const rows = [
    ...top.map((c) => ({ id: c.id, name: categories.get(c.id!)!.name, amount: c.amount, color: colors.get(c.id!)! })),
    ...(rest.length > 0 ? [{ id: rest.length === 1 ? rest[0].id : undefined, name: rest.length === 1 && rest[0].id === null ? "미분류" : rest.length === 1 ? categories.get(rest[0].id!)!.name : `나머지 ${rest.length}개`, amount: rest.reduce((s, c) => s + c.amount, 0), color: "var(--tag-gray)" }] : []),
  ];
  return (
    <Panel title="어디에 썼나" link={["통계 보기", "stats"]}>
      {rows.length === 0 ? (
        <Empty>이 달에 쓴 돈이 생기면 분류별로 나누어 보여줍니다.</Empty>
      ) : (
        <div className="my-auto flex flex-col items-center gap-4 py-1 @sm:flex-row @sm:gap-6">
          <Donut shares={rows} summary={`${monthLabel(month)} 분류별 지출`}>
            <span className="text-xs text-muted-foreground">합계</span>
            <span className="text-lg font-semibold tabular-nums">{compact(total)}</span>
          </Donut>
          <ul className="w-full min-w-0 flex-1">
            {rows.map((c) => (
              <li key={c.name}>
                <button
                  type="button"
                  onClick={() => {
                    if (c.id === undefined) return navigate("ledger", "stats");
                    setFilter({ ...NO_FILTER, type: "expense", categoryId: c.id ?? "none" });
                    navigate("ledger", "list");
                  }}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring touch:py-2"
                >
                  <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                  <CategoryIcon id={c.id ?? null} className="text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate text-left">{c.name}</span>
                  <span className="tabular-nums">{won(c.amount)}</span>
                  <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{Math.round((c.amount / total) * 100)}%</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/** 수입과 지출을 견주고, 예산이 얼마나 남았는지 */
function Flow() {
  const { data, month, now } = useLedger();
  const sum = totals(inMonth(data.transactions, month));
  const budget = budgetsFor(data, month).get(null);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5)).map((m) => ({ m, ...totals(inMonth(data.transactions, m)) }));
  const history = months.slice(months.findIndex((m) => m.income !== 0 || m.expense !== 0));
  const top = Math.max(sum.income, sum.expense, 1);
  const series = [
    { name: "수입", color: "var(--chart-3)", values: history.map((m) => m.income) },
    { name: "지출", color: "var(--chart-1)", values: history.map((m) => m.expense) },
  ];
  return (
    <Panel title={`${monthName(month)}에 남은 돈`}>
      <Big>{signed(sum.net)}</Big>
      {history.length > 1 && history.length <= 6 ? (
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground tabular-nums">
              수입 {won(sum.income)}, 지출 {won(sum.expense)}
            </span>
            <Legend series={series} />
          </div>
          <BarChart series={series} labels={history.map((m) => monthName(m.m))} titles={history.map((m) => monthLabel(m.m))} summary="달마다 수입과 지출" height={150} />
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {[
            { name: "들어온 돈", amount: sum.income, color: "var(--chart-3)" },
            { name: "나간 돈", amount: sum.expense, color: "var(--chart-1)" },
          ].map((r) => (
            <div key={r.name}>
              <p className="mb-1 flex justify-between text-sm">
                <span className="text-muted-foreground">{r.name}</span>
                <span className="tabular-nums">{won(r.amount)}원</span>
              </p>
              <div className="h-3 rounded-[4px] bg-muted">
                <div className="h-full animate-grow rounded-[4px]" style={{ width: `${Math.max(0, (r.amount / top) * 100)}%`, background: r.color }} />
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-auto pt-5">
        {budget ? (
          <button type="button" onClick={() => navigate("ledger", "budget")} className="-m-2 block w-[calc(100%+1rem)] rounded-md p-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
            <span className="mb-2 flex justify-between gap-3">
              <span className="text-muted-foreground">예산 {won(budget)}원</span>
              <span className={cn("tabular-nums", sum.expense > budget && "font-medium text-negative")}>{sum.expense > budget ? `${won(sum.expense - budget)}원 초과` : `${won(budget - sum.expense)}원 남음`}</span>
            </span>
            <Meter label="예산 사용" value={sum.expense} max={budget} mark={month === monthOf(now) ? dayOf(now) / daysIn(month) : undefined} className="h-2" />
          </button>
        ) : (
          <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>예산을 정하면 얼마나 남았는지 보여줍니다.</span>
            <Button variant="outline" size="sm" onClick={() => navigate("ledger", "budget")}>
              예산 정하기
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}

function Coming() {
  const { data, now } = useLedger();
  const all = upcoming(data, now, addDays(now, 31));
  const coming = all.filter((u) => u.kind === "card" || u.rule.type === "expense");
  const out = coming.reduce((s, u) => s + u.amount, 0);
  const income = all.reduce((s, u) => (u.kind === "recurring" && u.rule.type === "income" ? s + u.amount : s), 0);
  return (
    <Panel title="한 달 안에 나갈 돈" link={["고정 내역", "recurring"]}>
      {coming.length === 0 ? (
        <Empty>예정된 결제가 없습니다. 월세나 구독료를 고정 내역에 적어 두면 미리 알려 줍니다.</Empty>
      ) : (
        <>
          <Big>{won(out)}</Big>
          {income > 0 && (
            <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
              같은 동안 들어올 돈 <span className="text-positive">{signed(income)}원</span>
            </p>
          )}
          <ul className="mt-4 flex flex-col gap-3 text-sm">
            {coming.slice(0, 6).map((u, i) => {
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
                  <span className="tabular-nums">
                    {u.kind === "recurring" && u.rule.variesFrom && <span className="text-muted-foreground">약 </span>}
                    {won(u.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
          {coming.length > 6 && <p className="mt-3 text-xs text-muted-foreground">이 밖에 {coming.length - 6}건이 더 있습니다.</p>}
        </>
      )}
    </Panel>
  );
}

/** 아직 적은 것이 적을 때, 무엇을 더 적으면 화면이 채워지는지 알려 준다. 다 했거나 내역이 쌓이면 사라진다. */
function Setup({ wide }: { wide?: boolean }) {
  const { data, editTx } = useLedger();
  const [adding, setAdding] = useState<AccountKind | null>(null);
  const shown = visibleAccounts(data);
  const has = (...kinds: Account["kind"][]) => shown.some((a) => kinds.includes(a.kind));
  const items: { icon: LucideIcon; title: string; text: string; go: () => void }[] = [
    ...(has("credit") ? [] : [{ icon: CreditCard, title: "신용카드", text: `결제일마다 ${owedLabel("credit")}을 계산합니다`, go: () => setAdding("credit") }]),
    ...(has("savings", "invest") ? [] : [{ icon: Landmark, title: "저축과 투자", text: "순자산에 함께 넣습니다", go: () => setAdding("savings") }]),
    ...(data.recurring.length > 0 ? [] : [{ icon: Repeat, title: "고정 내역", text: "월세, 구독료, 월급을 저절로 적습니다", go: () => navigate("ledger", "recurring") }]),
    ...(data.transactions.some((t) => t.installments > 1 || t.installmentsPaid !== null) || !shown.some(isCredit)
      ? []
      : [{ icon: CalendarClock, title: "쓰던 할부", text: "남은 횟수와 금액만 적으면 됩니다", go: () => editTx({ installmentsPaid: 0 }) }]),
    ...(data.budgets.length > 0 ? [] : [{ icon: PiggyBank, title: "한 달 예산", text: "얼마나 남았는지 보여줍니다", go: () => navigate("ledger", "budget") }]),
  ];
  const few = data.transactions.length < 30 && items.length > 0;
  return (
    <>
      {few && (
        <Panel title="더 적으면 좋은 것">
          <ul className={cn("-mx-2", wide && "grid @xl:grid-cols-2")}>
            {items.map(({ icon: Icon, title, text, go }) => (
              <li key={title}>
                <button type="button" onClick={go} className="flex w-full items-center gap-3 rounded-md px-2 py-2.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{title}</span>
                    <span className="block text-xs text-muted-foreground">{text}</span>
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Exit>{adding && <AccountDialog kind={adding} onClose={() => setAdding(null)} />}</Exit>
    </>
  );
}

function Recent() {
  const { data, month, now } = useLedger();
  const current = month === monthOf(now);
  const txs = inMonth(data.transactions, month).filter((t) => t.date <= now || !current).sort(newestFirst).slice(0, 6);
  return (
    <Panel title="최근 내역" link={["모두 보기", "list"]}>
      {txs.length === 0 ? (
        <Empty>아직 내역이 없습니다.</Empty>
      ) : (
        <div className="-mx-2">
          {txs.map((t) => (
            <TxRow key={t.id} tx={t} showDate />
          ))}
        </div>
      )}
    </Panel>
  );
}
