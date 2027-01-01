import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { navigate } from "@/app/router";
import { PageHeader } from "@/app/PageHeader";
import { Collapse } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { counts, inMonth, sumByCategory, sumByPayee, totals } from "./calc";
import { BarChart, Legend } from "./charts";
import { addMonths, monthLabel } from "./dates";
import { signed, won } from "@/lib/money";
import { CategoryIcon } from "./icons";
import { Body, Empty, MonthPicker, Section } from "./parts";
import { NO_FILTER, useLedger } from "./store";

export function StatsView() {
  const { data, categories, month, setMonth, setFilter } = useLedger();
  const [span, setSpan] = useState<"month" | "year">("month");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [open, setOpen] = useState<string | null>(null);

  const months = useMemo(() => {
    const list = span === "year" ? Array.from({ length: 12 }, (_, i) => `${month.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`) : Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11));
    return list.map((m) => ({ month: m, ...totals(inMonth(data.transactions, m)) }));
  }, [data.transactions, month, span]);

  const period = span === "month" ? month : month.slice(0, 4);
  const previous = span === "month" ? addMonths(month, -1) : String(Number(period) - 1);
  const txs = data.transactions.filter((t) => t.date.startsWith(period));
  const sums = sumByCategory(txs, kind, categories);
  const before = new Map(sumByCategory(data.transactions.filter((t) => t.date.startsWith(previous)), kind, categories).map((c) => [c.id, c.amount]));
  const total = totals(txs);
  const whole = kind === "expense" ? total.expense : total.income;
  const top = Math.max(...sums.map((c) => c.amount), 1);
  const payees = sumByPayee(txs, kind).slice(0, 8);
  const tags = useMemo(() => {
    const out = new Map<string, number>();
    for (const t of txs) if (counts(t) && t.type === kind) for (const tag of t.tags) out.set(tag, (out.get(tag) ?? 0) + t.amount);
    return [...out].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [txs, kind]);
  const show = (categoryId: string) => {
    setFilter({ ...NO_FILTER, type: kind, categoryId });
    navigate("ledger", "list");
  };
  const series = [
    { name: "수입", color: "var(--chart-1)", values: months.map((m) => m.income) },
    { name: "지출", color: "var(--chart-2)", values: months.map((m) => m.expense) },
  ];

  return (
    <>
      <PageHeader
        title="통계"
        actions={
          <Tabs value={span} onValueChange={(v) => setSpan(v as typeof span)}>
            <TabsList>
              <TabsTrigger value="month">월</TabsTrigger>
              <TabsTrigger value="year">연</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      >
        <MonthPicker />
      </PageHeader>
      <Body>
        <Section title={span === "year" ? `${period}년 수입과 지출` : "최근 12개월 수입과 지출"} aside={<Legend series={series} />}>
          <BarChart
            series={series}
            labels={months.map((m) => `${Number(m.month.slice(5))}월`)}
            titles={months.map((m) => monthLabel(m.month))}
            summary="월별 수입과 지출"
            selected={span === "month" ? 11 : undefined}
            onSelect={(i) => setMonth(months[i].month)}
            height={220}
          />
        </Section>
        <dl className="mt-6 grid grid-cols-3 border-y py-4">
          {([["수입", won(total.income), "text-positive"], ["지출", won(total.expense), ""], ["남은 돈", signed(total.net), ""]] as const).map(([label, value, color]) => (
            <div key={label} className="px-2">
              <dt className="text-xs text-muted-foreground">
                {span === "year" ? `${period}년` : monthLabel(period)} {label}
              </dt>
              <dd className={cn("mt-1 text-base font-semibold whitespace-nowrap @sm/main:text-xl", color)}>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <Section
            title="분류별"
            aside={
              <Tabs value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                <TabsList>
                  <TabsTrigger value="expense">지출</TabsTrigger>
                  <TabsTrigger value="income">수입</TabsTrigger>
                </TabsList>
              </Tabs>
            }
          >
            {sums.length === 0 && <Empty>이 기간에는 {kind === "expense" ? "지출" : "수입"}이 없습니다.</Empty>}
            <ul className="divide-y">
              {sums.map((c) => {
                const id = c.id ?? "none";
                const diff = c.amount - (before.get(c.id) ?? 0);
                const expanded = open === id;
                return (
                  <li key={id} className="py-1">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : id)}
                      className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[1rem_minmax(0,1fr)_auto_1rem] items-center gap-x-3 gap-y-1.5 rounded-md px-2 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <CategoryIcon id={c.id} className="text-muted-foreground" />
                      <span className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
                        <span className="truncate font-medium">{categories.get(c.id ?? "")?.name ?? "미분류"}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{whole > 0 ? Math.round((c.amount / whole) * 100) : 0}%</span>
                      </span>
                      <span className="flex items-baseline gap-3 tabular-nums">
                        <span className="text-xs text-muted-foreground @max-md/main:hidden">
                          {before.size === 0 || diff === 0 ? "" : `${span === "month" ? "지난달" : "지난해"}보다 ${signed(diff)}`}
                        </span>
                        <span className="w-24 text-right">{won(c.amount)}</span>
                      </span>
                      <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                      <span className="col-start-2 col-end-4 block h-2">
                        <span className="block h-full animate-grow rounded-r-[4px] transition-[width] duration-300 ease-soft" style={{ width: `${Math.max(0, (c.amount / top) * 100)}%`, background: kind === "expense" ? "var(--chart-2)" : "var(--chart-1)" }} />
                      </span>
                    </button>
                    <Collapse open={expanded}>
                      <div className="pr-7 pb-2 pl-7 text-sm">
                        {[...c.children].sort((a, b) => b[1] - a[1]).map(([child, amount]) => (
                          <p key={child} className="flex justify-between py-1 text-muted-foreground">
                            <span>{categories.get(child)?.name}</span>
                            <span className="tabular-nums">{won(amount)}</span>
                          </p>
                        ))}
                        <Button variant="link" size="sm" className="h-7 px-0" onClick={() => show(id)}>
                          {span === "month" ? `내역 ${c.count}건 보기` : `${monthLabel(month)} 내역 보기`}
                        </Button>
                      </div>
                    </Collapse>
                  </li>
                );
              })}
            </ul>
          </Section>
          <div className="flex flex-col gap-8">
            <Section title={kind === "expense" ? "많이 쓴 곳" : "들어온 곳"}>
              {payees.length === 0 && <Empty>내용을 적은 내역이 없습니다.</Empty>}
              <ol className="flex flex-col gap-2 text-sm">
                {payees.map((p) => (
                  <li key={p.payee} className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate">{p.payee}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{p.count}번</span>
                    <span className="w-20 text-right tabular-nums">{won(p.amount)}</span>
                  </li>
                ))}
              </ol>
            </Section>
            {tags.length > 0 && (
              <Section title="태그별">
                <ul className="flex flex-col gap-2 text-sm">
                  {tags.map(([tag, amount]) => (
                    <li key={tag} className="flex justify-between gap-2">
                      <span className="truncate">{tag}</span>
                      <span className="tabular-nums">{won(amount)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        </div>
      </Body>
    </>
  );
}
