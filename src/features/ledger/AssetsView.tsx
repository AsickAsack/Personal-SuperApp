import { useVirtualizer } from "@tanstack/react-virtual";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Plus, Scale, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/app/PageHeader";
import { Exit } from "@/components/motion";
import { navigate } from "@/app/router";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Account } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { accountGroups, Balance, owedLabel } from "./AccountParts";
import { AccountDialog, AdjustDialog } from "./AccountDialog";
import { AssetLockMenu, AssetLockOffer } from "./AssetLock";
import { netWorth, netWorthSeries } from "./calc";
import { LineChart } from "./charts";
import { monthLabel, shortDate } from "./dates";
import { signed, won } from "@/lib/money";
import { ACCOUNT_KINDS } from "./icons";
import { Body, Empty, Section } from "./parts";
import { useLedger, visibleAccounts } from "./store";
import { newestFirst, TxRow } from "./TxList";

export function AssetsView() {
  const { data, balances, now } = useLedger();
  const [adding, setAdding] = useState(false);
  const worth = netWorth(data, balances);
  const series = useMemo(() => netWorthSeries(data, now, 12), [data, now]);
  const change = series.length > 1 ? worth.net - series[series.length - 2].net : null;
  const hidden = data.accounts.filter((a) => a.archived);

  return (
    <>
      <PageHeader
        title="자산"
        actions={
          <div className="flex gap-1.5">
            <AssetLockMenu />
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus /> 자산 추가
            </Button>
          </div>
        }
      />
      <Body>
        {data.accounts.length === 0 ? (
          <Empty action={<Button size="sm" variant="outline" onClick={() => setAdding(true)}>첫 계좌 추가</Button>}>통장, 현금, 카드, 투자, 대출을 등록하면 순자산을 계산합니다.</Empty>
        ) : (
          <>
            <AssetLockOffer className="mb-5" />
            <p className="text-sm text-muted-foreground">순자산</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight">
              {won(worth.net)}
              <span className="ml-1 text-xl font-medium">원</span>
            </p>
            <p className="mt-1.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground tabular-nums">
              <span>자산 {won(worth.assets)}</span>
              <span>빚 {won(worth.debts)}</span>
              {change !== null && <span className={cn(change > 0 && "text-positive", change < 0 && "text-negative")}>지난달 말보다 {signed(change)}</span>}
            </p>
            {series.length > 1 && (
              <div className="mt-4">
                <LineChart
                  series={[{ name: "순자산", color: "var(--chart-1)", values: series.map((s) => s.net) }]}
                  labels={series.map((s) => `${Number(s.month.slice(5))}월`)}
                  titles={series.map((s) => monthLabel(s.month))}
                  summary="월말 순자산"
                  height={200}
                />
              </div>
            )}
            <div className="mt-8 flex flex-col gap-8">
              {accountGroups(visibleAccounts(data)).map(({ group, accounts }) => (
                <Section key={group} title={group} aside={<GroupTotal accounts={accounts} />}>
                  <AccountRows accounts={accounts} />
                </Section>
              ))}
              {hidden.length > 0 && (
                <Section title="숨긴 계좌">
                  <AccountRows accounts={hidden} />
                </Section>
              )}
            </div>
          </>
        )}
      </Body>
      <Exit>{adding && <AccountDialog onClose={() => setAdding(false)} />}</Exit>
    </>
  );
}

function GroupTotal({ accounts }: { accounts: Account[] }) {
  const { balances } = useLedger();
  // 체크카드는 연결 계좌에서 빠지므로 셀 금액이 없다.
  const own = accounts.filter((a) => a.kind !== "debit");
  if (own.length === 0) return null;
  return (
    <>
      <Balance account={own[0]} value={own.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0)} label />원
    </>
  );
}

function AccountRows({ accounts }: { accounts: Account[] }) {
  const { balances, accounts: all } = useLedger();
  return (
    <ul className="divide-y border-y">
      {accounts.map((a) => {
        const { icon: Icon, label } = ACCOUNT_KINDS[a.kind];
        return (
          <li key={a.id}>
            <button type="button" onClick={() => navigate("ledger", "account", a.id)} className="flex w-full items-center gap-3 rounded-md px-2 py-2.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
              <Icon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">
                {a.name}
                <span className="ml-2 text-xs text-muted-foreground">
                  {label}
                  {!a.inTotal && ", 순자산에서 뺌"}
                </span>
              </span>
              <span className="tabular-nums">
                {a.kind === "debit" ? <span className="text-xs text-muted-foreground">{all.get(a.payAccountId ?? "")?.name}에서 출금</span> : <Balance account={a} value={balances.get(a.id) ?? 0} label />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** 계좌나 카드를 고치고, 숨기고, 지우는 메뉴 */
export function AccountMenu({ account }: { account: Account }) {
  const { data, save, remove } = useLedger();
  const [open, setOpen] = useState<"edit" | "adjust" | null>(null);
  const used =
    data.transactions.some((t) => t.accountId === account.id || t.toAccountId === account.id) ||
    data.recurring.some((r) => r.accountId === account.id || r.toAccountId === account.id) ||
    data.accounts.some((a) => a.payAccountId === account.id);
  return (
    <>
      {account.kind !== "debit" && (
        <Button variant="outline" size="sm" onClick={() => setOpen("adjust")}>
          <Scale /> {account.kind === "invest" || account.kind === "property" ? "평가액 바꾸기" : "잔액 맞추기"}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`${account.name} 메뉴`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpen("edit")}>
            <Pencil /> 고치기
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => save("accounts", { ...account, archived: !account.archived })}>
            {account.archived ? <ArchiveRestore /> : <Archive />} {account.archived ? "다시 보이기" : "숨기기"}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={async () => {
              if (used) toast("내역이 있는 계좌는 지울 수 없습니다.", { description: "쓰지 않는 계좌는 숨기면 목록에서 사라지고 내역은 남습니다." });
              else if (await remove("accounts", account.id)) navigate("ledger", "assets");
            }}
          >
            <Trash2 /> 삭제
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Exit>{open === "edit" && <AccountDialog account={account} onClose={() => setOpen(null)} />}</Exit>
      <Exit>{open === "adjust" && <AdjustDialog account={account} onClose={() => setOpen(null)} />}</Exit>
    </>
  );
}

export function AccountView({ account }: { account: Account }) {
  const { data, balances, editTx } = useLedger();
  const txs = useMemo(
    () => data.transactions.filter((t) => t.accountId === account.id || t.toAccountId === account.id).sort(newestFirst),
    [data.transactions, account.id],
  );
  const scroller = useRef<HTMLDivElement>(null);
  const rows = useVirtualizer({ count: txs.length, getScrollElement: () => scroller.current, estimateSize: () => 38, getItemKey: (i) => txs[i].id, overscan: 12 });
  const { label } = ACCOUNT_KINDS[account.kind];
  const balance = balances.get(account.id) ?? 0;
  return (
    <>
      <PageHeader title={account.name} actions={<AccountMenu account={account} />} />
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 pt-4 pb-16 @3xl/main:px-8">
          <p className="text-sm text-muted-foreground">{owedLabel(account.kind) ? `${label}, ${balance > 0 ? "더 낸 돈" : owedLabel(account.kind)}` : label}</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight">
            <Balance account={account} value={balance} />
            <span className="ml-1 text-lg font-medium">원</span>
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {shortDate(account.openedOn)}에 <Balance account={account} value={account.openingBalance} />원으로 시작{account.memo && `. ${account.memo}`}
          </p>
          <Section title={`내역 ${won(txs.length)}건`} aside={<Button variant="outline" size="sm" onClick={() => editTx({ accountId: account.id })}><Plus /> 내역 추가</Button>} className="mt-8">
            {txs.length === 0 && <Empty>아직 내역이 없습니다.</Empty>}
            <ul className="relative -mx-2" style={{ height: rows.getTotalSize() }}>
              {rows.getVirtualItems().map((item) => (
                <li key={item.key} className="absolute inset-x-0 top-0" style={{ height: item.size, transform: `translateY(${item.start}px)` }}>
                  <TxRow tx={txs[item.index]} showDate className="h-full" />
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </>
  );
}
