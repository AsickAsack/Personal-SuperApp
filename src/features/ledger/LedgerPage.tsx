import { BellRing, CalendarClock, CalendarDays, ChartColumn, CreditCard, LayoutDashboard, List, Lock, MessageSquareText, PiggyBank, Plus, Repeat, Tags, Wallet } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useApp } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { navigate, replaceRoute, useRoute } from "@/app/router";
import { shortcut, useShortcut } from "@/app/shortcut";
import { SidebarHeading, SidebarItem, SidebarPanel } from "@/app/Sidebar";
import { Exit, Slide } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/tooltip";
import { useLayout } from "@/lib/screen";
import { accountGroups, Balance } from "./AccountParts";
import { AccountDialog } from "./AccountDialog";
import { AssetLockScreen } from "./AssetLock";
import { AccountView, AssetsView } from "./AssetsView";
import { BudgetView } from "./BudgetView";
import { CalendarView } from "./CalendarView";
import { CardsView } from "./CardsView";
import { CategoriesView } from "./CategoriesView";
import { isCard } from "./calc";
import { monthOf } from "./dates";
import { ACCOUNT_KINDS } from "./icons";
import { InstallmentsView } from "./InstallmentsView";
import { Body, MonthPicker } from "./parts";
import { RecurringPage } from "./RecurringPage";
import { ReviewView } from "./ReviewView";
import { SmsDialog } from "./SmsDialog";
import { StatsView } from "./StatsView";
import { LedgerProvider, NO_FILTER, useLedger, visibleAccounts } from "./store";
import { SummaryView } from "./SummaryView";
import { TxDialog } from "./TxDialog";
import { TxList } from "./TxList";
import { useWaitingCount } from "./useAlertItems";

const MENU = [
  { id: "summary", label: "요약", icon: LayoutDashboard },
  { id: "list", label: "내역", icon: List },
  { id: "review", label: "확인할 내역", icon: BellRing },
  { id: "calendar", label: "달력", icon: CalendarDays },
  { id: "stats", label: "통계", icon: ChartColumn },
  { id: "budget", label: "예산", icon: PiggyBank },
  { id: "recurring", label: "고정 내역", icon: Repeat },
  { id: "cards", label: "카드", icon: CreditCard },
  { id: "installments", label: "할부", icon: CalendarClock },
  { id: "assets", label: "자산", icon: Wallet },
] as const;

export function LedgerPage() {
  return (
    <LedgerProvider>
      <Ledger />
    </LedgerProvider>
  );
}

function Ledger() {
  const { data, accounts, balances, locked, pending, editTx, draft, month, setMonth, setFilter } = useLedger();
  const { params } = useRoute();
  const waiting = useWaitingCount() + pending.size;
  const view = params[0] === "tx" ? "list" : (params[0] ?? "summary");

  const account = view === "account" ? accounts.get(params[1] ?? "") : undefined;
  const empty = data.accounts.length === 0;
  useShortcut("KeyJ", () => !empty && !draft && editTx({}));

  // 전체 검색에서 고른 내역(#/ledger/tx/<id>)을 그 달의 목록 위에 연다.
  const wanted = params[0] === "tx" ? params[1] : undefined;
  useEffect(() => {
    if (!wanted) return;
    const tx = data.transactions.find((t) => t.id === wanted);
    if (tx) {
      setMonth(monthOf(tx.date));
      setFilter(NO_FILTER);
      editTx(tx);
    }
    replaceRoute("ledger", "list");
  }, [wanted, data.transactions, setMonth, setFilter, editTx]);

  return (
    <>
      <ViewTabs view={view} />
      <SidebarPanel>
        <div className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto">
          {MENU.map(({ id, label, icon: Icon }) => (
            <SidebarItem key={id} active={view === id} onClick={() => navigate("ledger", id)}>
              <Icon className="text-muted-foreground" />
              {label}
              {id === "review" && waiting > 0 && <Badge className="ml-auto tabular-nums">{waiting}</Badge>}
            </SidebarItem>
          ))}
          <SidebarItem active={view === "categories"} onClick={() => navigate("ledger", "categories")}>
            <Tags className="text-muted-foreground" />
            분류
          </SidebarItem>
          {accountGroups(visibleAccounts(data)).map(({ group, accounts }) => (
            <div key={group} role="group" aria-label={group} className="mt-4 flex flex-col gap-px">
              <SidebarHeading>{group === "카드" ? "카드, 앞으로 낼 돈" : group}</SidebarHeading>
              {accounts.map((a) => {
                const Icon = ACCOUNT_KINDS[a.kind].icon;
                const open = isCard(a) ? view === "cards" && params[1] === a.id : account?.id === a.id;
                return (
                  <SidebarItem key={a.id} active={open} onClick={() => navigate("ledger", isCard(a) ? "cards" : "account", a.id)}>
                    <Icon className="text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{a.name}</span>
                    {locked && !isCard(a) ? (
                      <Lock aria-label="금액 가림" className="size-3 text-muted-foreground" />
                    ) : a.kind === "debit" ? (
                      <span className="text-xs text-muted-foreground">체크</span>
                    ) : (
                      <Balance account={a} value={balances.get(a.id) ?? 0} className="text-xs text-muted-foreground" />
                    )}
                  </SidebarItem>
                );
              })}
            </div>
          ))}
        </div>
      </SidebarPanel>

      {empty && view !== "categories" ? (
        <Welcome />
      ) : locked && (account ? !isCard(account) : view === "assets" || view === "account") ? (
        <AssetLockScreen />
      ) : account ? (
        <AccountView key={account.id} account={account} />
      ) : view === "review" ? (
        <ReviewView />
      ) : view === "stats" ? (
        <StatsView />
      ) : view === "budget" ? (
        <BudgetView />
      ) : view === "recurring" ? (
        <RecurringPage />
      ) : view === "cards" ? (
        <CardsView />
      ) : view === "installments" ? (
        <InstallmentsView />
      ) : view === "assets" || view === "account" ? (
        <AssetsView />
      ) : view === "categories" ? (
        <CategoriesView />
      ) : (
        <>
          <MonthHeader title={view === "list" ? "내역" : view === "calendar" ? "달력" : "요약"} />
          {view === "list" || view === "calendar" ? (
            <Slide key={view} value={month} className="flex min-h-0 flex-1 flex-col">
              {view === "list" ? <TxList /> : <CalendarView />}
            </Slide>
          ) : (
            <SummaryView />
          )}
        </>
      )}
      <TxDialog />
    </>
  );
}

/** 사이드바가 닫혀 있는 폰과 펼친 폴드에서 보기를 바로 바꾸는 줄 */
function ViewTabs({ view }: { view: string }) {
  const { sidebarOpen } = useApp();
  const layout = useLayout();
  const bar = useRef<HTMLElement>(null);
  const shown = layout === "phone" || (layout === "rail" && !sidebarOpen);
  useEffect(() => {
    bar.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [view, shown]);
  if (!shown) return null;
  return (
    <nav ref={bar} aria-label="가계부 보기" className="order-first flex shrink-0 gap-1 overflow-x-auto border-b px-3 [scrollbar-width:none]">
      {[...MENU, { id: "categories", label: "분류" }].map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-current={view === id || (view === "account" && id === "assets") ? "page" : undefined}
          onClick={() => navigate("ledger", id)}
          className="h-10 shrink-0 border-b-2 border-transparent px-2.5 text-sm whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:border-primary aria-[current]:font-medium aria-[current]:text-foreground"
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

function MonthHeader({ title }: { title: ReactNode }) {
  const { editTx } = useLedger();
  const [sms, setSms] = useState(false);
  return (
    <PageHeader
      title={<span className="@max-md/main:hidden">{title}</span>}
      actions={
        <div className="flex gap-1.5">
          <Button variant="ghost" size="sm" aria-label="문자 붙여넣기" onClick={() => setSms(true)}>
            <MessageSquareText /> <span className="@max-2xl/main:hidden">문자 붙여넣기</span>
          </Button>
          <Hint label="내역 추가" shortcut={shortcut("J")}>
            <Button size="sm" aria-label="내역 추가" onClick={() => editTx({})}>
              <Plus /> <span className="@max-md/main:hidden">내역 추가</span>
            </Button>
          </Hint>
          <Exit>{sms && <SmsDialog onClose={() => setSms(false)} />}</Exit>
        </div>
      }
    >
      <MonthPicker />
    </PageHeader>
  );
}

/** 처음 여는 화면. 계좌가 하나는 있어야 내역을 적을 수 있다. */
function Welcome() {
  const [adding, setAdding] = useState<"bank" | "credit" | "cash" | null>(null);
  return (
    <>
      <PageHeader title="가계부" />
      <Body className="max-w-xl pt-16">
        <h2 className="text-2xl font-semibold tracking-tight">돈이 드나드는 곳부터 적어 주세요</h2>
        <p className="mt-2 text-sm text-muted-foreground">통장이나 카드를 하나 등록하면 수입과 지출을 적을 수 있습니다. 나머지는 나중에 자산 화면에서 더하면 됩니다.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button onClick={() => setAdding("bank")}>통장 추가</Button>
          <Button variant="outline" onClick={() => setAdding("credit")}>카드 추가</Button>
          <Button variant="outline" onClick={() => setAdding("cash")}>현금 추가</Button>
        </div>
      </Body>
      <Exit>{adding && <AccountDialog kind={adding} onClose={() => setAdding(null)} />}</Exit>
    </>
  );
}
