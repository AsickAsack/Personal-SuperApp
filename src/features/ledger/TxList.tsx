import { useVirtualizer } from "@tanstack/react-virtual";
import { Search, X } from "lucide-react";
import { useMemo, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Tx } from "@/data/ledger";
import { hangulIncludes } from "@/lib/hangul";
import { TOUCH } from "@/lib/screen";
import { cn } from "@/lib/utils";
import { inMonth, totals } from "./calc";
import { dateLabel } from "./dates";
import { signed, won } from "@/lib/money";
import { TxIcon } from "./icons";
import { AccountSelect, Empty, TxAmount } from "./parts";
import { type Filter, NO_FILTER, sortedCategories, useLedger } from "./store";

/** 최근 날짜가 위, 같은 날은 나중에 적은 것이 위 */
export const newestFirst = (a: Tx, b: Tx) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt || a.id.localeCompare(b.id);

/** 한 건. 목록, 달력, 계좌 화면에서 같이 쓴다. 창이 아니라 놓인 칸의 너비에 맞춰 열을 줄인다. */
export function TxRow({ tx, showDate, className }: { tx: Tx; showDate?: boolean; className?: string }) {
  const { accounts, categories, pending, editTx } = useLedger();
  const category = categories.get(tx.categoryId ?? "");
  const parent = categories.get(category?.parentId ?? "");
  const name = (id: string | null) => accounts.get(id ?? "")?.name ?? "계좌 없음";
  const kind = tx.installmentsPaid !== null ? "쓰던 할부" : tx.type === "transfer" ? "이체" : tx.type === "adjust" ? "잔액 보정" : category ? (parent ? `${parent.name} › ${category.name}` : category.name) : "미분류";
  return (
    <button
      type="button"
      onClick={() => editTx(tx)}
      className={cn("@container flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <TxIcon tx={tx} className="text-muted-foreground" />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate">{tx.payee || kind}</span>
        {(tx.installments > 1 || tx.installmentsPaid !== null) && <span className="shrink-0 text-xs text-muted-foreground">{tx.installmentsPaid === null ? `${tx.installments}개월` : `할부 ${tx.installments}번 남음`}</span>}
        {pending.has(tx.id) && <Badge className="shrink-0">금액 확인</Badge>}
        {tx.tags.slice(0, 3).map((tag) => (
          <Badge key={tag} className="hidden @2xl:inline-flex">
            {tag}
          </Badge>
        ))}
        {tx.memo && <span className="hidden truncate text-xs text-muted-foreground @2xl:block">{tx.memo}</span>}
      </span>
      <span className={cn("hidden w-36 shrink-0 truncate text-xs text-muted-foreground", showDate ? "@md:block" : "@2xl:block")}>{showDate ? dateLabel(tx.date) : kind}</span>
      <span className={cn("hidden w-40 shrink-0 truncate text-xs text-muted-foreground", showDate ? "@2xl:block" : "@md:block")}>
        {tx.type === "transfer" ? `${name(tx.accountId)} → ${name(tx.toAccountId)}` : name(tx.accountId)}
      </span>
      <TxAmount tx={tx} className="w-28 shrink-0 text-right" />
    </button>
  );
}

type Row = { kind: "day"; date: string; income: number; expense: number } | { kind: "tx"; tx: Tx };

export function TxList() {
  const { data, categories, accounts, month, filter, setFilter, editTx } = useLedger();
  const set = (patch: Partial<Filter>) => setFilter({ ...filter, ...patch });
  const filtered = filter.query.trim() || filter.type || filter.accountId || filter.categoryId;

  const { rows, sum, count } = useMemo(() => {
    const words = filter.query.trim().split(/\s+/).filter(Boolean);
    const amount = Number(filter.query.replace(/[,원\s]/g, ""));
    const txs = (filter.allMonths ? data.transactions : inMonth(data.transactions, month))
      .filter((t) => {
        if (filter.type && t.type !== filter.type) return false;
        if (filter.accountId && t.accountId !== filter.accountId && t.toAccountId !== filter.accountId) return false;
        const category = categories.get(t.categoryId ?? "");
        if (filter.categoryId === "none") {
          if (category || t.type === "transfer" || t.type === "adjust") return false;
        } else if (filter.categoryId && category?.id !== filter.categoryId && category?.parentId !== filter.categoryId) return false;
        if (words.length === 0 || (amount && Math.abs(t.amount) === amount)) return true;
        const text = [t.payee, t.memo, ...t.tags, category?.name, accounts.get(t.accountId ?? "")?.name].filter(Boolean).join("\n");
        return words.every((w) => hangulIncludes(text, w));
      })
      .sort(newestFirst);
    const rows: Row[] = [];
    let day: (Row & { kind: "day" }) | undefined;
    for (const tx of txs) {
      if (day?.date !== tx.date) rows.push((day = { kind: "day", date: tx.date, income: 0, expense: 0 }));
      if (!tx.excluded && tx.type === "income") day.income += tx.amount;
      if (!tx.excluded && tx.type === "expense") day.expense += tx.amount;
      rows.push({ kind: "tx", tx });
    }
    return { rows, sum: totals(txs), count: txs.length };
  }, [data.transactions, categories, accounts, month, filter]);

  const kind = filter.type === "income" ? "income" : "expense";
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-4 pt-3 @3xl/main:px-8">
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <div className="relative min-w-48 flex-1">
          <Search aria-hidden className="absolute inset-y-0 left-2.5 my-auto size-4 text-muted-foreground" />
          <Input type="search" aria-label="내역 검색" placeholder="내용, 메모, 태그, 금액 검색" value={filter.query} onChange={(e) => set({ query: e.target.value })} className="pl-8" />
        </div>
        <Tabs value={filter.type ?? "all"} onValueChange={(v) => set({ type: v === "all" ? null : (v as Tx["type"]), categoryId: null })}>
          <TabsList>
            <TabsTrigger value="all">전체</TabsTrigger>
            <TabsTrigger value="expense">지출</TabsTrigger>
            <TabsTrigger value="income">수입</TabsTrigger>
            <TabsTrigger value="transfer">이체</TabsTrigger>
          </TabsList>
        </Tabs>
        <AccountSelect value={filter.accountId} onChange={(accountId) => set({ accountId })} clearable="모든 계좌" className="w-36 @max-md/main:w-auto @max-md/main:flex-1" />
        {filter.type !== "transfer" && (
          <Select value={filter.categoryId ?? "all"} onValueChange={(v) => set({ categoryId: v === "all" ? null : v })}>
            <SelectTrigger aria-label="분류" className="w-32 @max-md/main:w-auto @max-md/main:flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">모든 분류</SelectItem>
              {sortedCategories(data, kind).flatMap((c) => [
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>,
                ...sortedCategories(data, kind, c.id).map((s) => (
                  <SelectItem key={s.id} value={s.id} className="pl-6 text-muted-foreground">
                    {s.name}
                  </SelectItem>
                )),
              ])}
              <SelectItem value="none">미분류</SelectItem>
            </SelectContent>
          </Select>
        )}
        <Button variant={filter.allMonths ? "secondary" : "ghost"} size="sm" aria-pressed={filter.allMonths} onClick={() => set({ allMonths: !filter.allMonths })}>
          전체 기간
        </Button>
        {(filtered || filter.allMonths) && (
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setFilter(NO_FILTER)}>
            <X /> 초기화
          </Button>
        )}
      </div>
      <div className="flex gap-5 border-b px-2 pb-2.5 text-sm whitespace-nowrap @max-md/main:justify-between @max-md/main:gap-2 @max-md/main:px-1 @max-md/main:text-xs text-muted-foreground tabular-nums">
        <span>{won(count)}건</span>
        <span>
          지출 <b className="font-medium text-foreground">{won(sum.expense)}</b>
        </span>
        <span>
          수입 <b className="font-medium text-positive">{won(sum.income)}</b>
        </span>
        <span>
          남은 돈 <b className="font-medium text-foreground">{signed(sum.net)}</b>
        </span>
      </div>
      {rows.length === 0 ? (
        <Empty action={!filtered && <Button size="sm" variant="outline" onClick={() => editTx({})}>첫 내역 적기</Button>}>
          {filtered ? "조건에 맞는 내역이 없습니다." : "이 달에는 아직 내역이 없습니다."}
        </Empty>
      ) : (
        <Rows rows={rows} />
      )}
    </div>
  );
}

function Rows({ rows }: { rows: Row[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const list = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) => (rows[i].kind === "day" ? 40 : TOUCH ? 44 : 38),
    getItemKey: (i) => {
      const row = rows[i];
      return row.kind === "day" ? row.date : row.tx.id;
    },
    overscan: 12,
  });
  return (
    <div ref={scroller} className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2 pb-10">
      <ul className="relative" style={{ height: list.getTotalSize() }}>
        {list.getVirtualItems().map((item) => {
          const row = rows[item.index];
          return (
            <li key={item.key} className="absolute inset-x-0 top-0" style={{ height: item.size, transform: `translateY(${item.start}px)` }}>
              {row.kind === "tx" ? (
                <TxRow tx={row.tx} className="h-full" />
              ) : (
                <div className="flex h-full items-end justify-between px-2 pb-1.5 text-xs text-muted-foreground">
                  <span className="font-medium">{dateLabel(row.date)}</span>
                  <span className="flex gap-3 tabular-nums">
                    {row.income !== 0 && <span className="text-positive">{signed(row.income)}</span>}
                    {row.expense !== 0 && <span>{won(row.expense)}</span>}
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
