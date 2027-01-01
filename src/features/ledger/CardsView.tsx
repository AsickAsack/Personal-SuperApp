import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { navigate, useRoute } from "@/app/router";
import { PageHeader } from "@/app/PageHeader";
import { Exit } from "@/components/motion";
import { Button } from "@/components/ui/button";
import type { Account } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { AccountDialog } from "./AccountDialog";
import { AccountMenu } from "./AssetsView";
import { cardPayment } from "./autopost";
import { cardUsage, closingMonth, type CreditCard, dueDate, inMonth, isCard, isCredit, nextStatement, type Statement, statements } from "./calc";
import { addMonths, dateIn, daysBetween, monthLabel, monthOf, shortDate } from "./dates";
import { signed, won } from "@/lib/money";
import { ACCOUNT_KINDS, CategoryIcon } from "./icons";
import { Body, Empty, Meter, Section } from "./parts";
import { useLedger, visibleAccounts } from "./store";
import { newestFirst, TxRow } from "./TxList";

export function CardsView() {
  const { data, now } = useLedger();
  const { params } = useRoute();
  const [adding, setAdding] = useState(false);
  const cards = visibleAccounts(data).filter(isCard);
  const card = data.accounts.find((a) => a.id === params[1] && isCard(a)) ?? cards[0];

  return (
    <>
      <PageHeader
        title="카드"
        actions={
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus /> 카드 추가
          </Button>
        }
      />
      <Body>
        {!card ? (
          <Empty action={<Button variant="outline" size="sm" onClick={() => setAdding(true)}>첫 카드 추가</Button>}>카드를 등록하면 결제일마다 얼마가 빠져나가는지, 실적을 얼마나 채웠는지 보여줍니다.</Empty>
        ) : (
          <>
            <div role="tablist" aria-label="카드" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {cards.map((c) => (
                <CardTab key={c.id} card={c} active={c.id === card.id} />
              ))}
            </div>
            <div key={card.id} className="mt-8 animate-page">
              <div className="mb-5 flex items-center gap-2">
                <h2 className="flex-1 text-lg font-semibold">{card.name}</h2>
                <AccountMenu account={card} />
              </div>
              {isCredit(card) ? <CreditDetail card={card} /> : <DebitDetail card={card} month={monthOf(now)} />}
            </div>
          </>
        )}
      </Body>
      <Exit>{adding && <AccountDialog kind="credit" onClose={() => setAdding(false)} />}</Exit>
    </>
  );
}

function CardTab({ card, active }: { card: Account; active: boolean }) {
  const { data, now } = useLedger();
  const { icon: Icon, label } = ACCOUNT_KINDS[card.kind];
  let headline = `${Number(monthOf(now).slice(5))}월 사용`;
  let amount = cardUsage(card, data.transactions, monthOf(now));
  if (isCredit(card)) {
    const closing = nextStatement(card, now);
    const s = statements(card, data.transactions).get(closing);
    headline = `${shortDate(dueDate(card, closing))} 결제`;
    amount = (s?.total ?? 0) - (s?.paid ?? 0);
  }
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={() => navigate("ledger", "cards", card.id)}
      className={cn("rounded-lg border p-3.5 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", active && "border-primary bg-primary/6 hover:bg-primary/10")}
    >
      <span className="flex items-center gap-2 text-sm">
        <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
        <span className="truncate font-medium">{card.name}</span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">{label}</span>
      </span>
      <span className="mt-3 flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground">{headline}</span>
        <span className="text-lg font-semibold">{won(amount)}원</span>
      </span>
    </button>
  );
}

function Target({ card }: { card: Account }) {
  const { data, now } = useLedger();
  if (!card.monthlyTarget) return null;
  const used = cardUsage(card, data.transactions, monthOf(now));
  const left = card.monthlyTarget - used;
  return (
    <div>
      <p className="mb-2 flex justify-between text-sm">
        <span>이번 달 실적</span>
        <span className="text-muted-foreground tabular-nums">
          {won(used)} / {won(card.monthlyTarget)}
        </span>
      </p>
      <Meter plain label="이번 달 실적" value={used} max={card.monthlyTarget} />
      <p className="mt-1.5 text-xs text-muted-foreground">{left > 0 ? `${won(left)}원 더 쓰면 채웁니다.` : "실적을 채웠습니다."} 카드사가 빼는 항목은 반영하지 않습니다.</p>
    </div>
  );
}

function CreditDetail({ card }: { card: CreditCard }) {
  const { data, accounts, categories, balances, now, save, editTx } = useLedger();
  const all = statements(card, data.transactions);
  const next = nextStatement(card, now);
  const [closing, setClosing] = useState(next);
  const s: Statement = all.get(closing) ?? {
    closing, due: dueDate(card, closing), from: "", to: dateIn(closing, card.closingDay), lines: [], total: 0, paid: 0,
  };
  const debt = -(balances.get(card.id) ?? 0);
  // 아직 오지 않은 청구서에 남아 있는 할부 원금
  const later = [...all.values()].filter((x) => x.closing > closingMonth(card, now)).reduce((sum, x) => sum + x.lines.reduce((t, l) => t + (l.part > 1 ? l.amount : 0), 0), 0);
  const rest = s.total - s.paid;
  const open = s.to >= now;
  const state = s.total <= 0 && s.paid === 0 ? "청구 없음" : rest <= 0 ? "납부 완료" : s.due < now ? "결제일 지남" : open ? "이용 중" : `${daysBetween(now, s.due)}일 뒤 결제`;

  const pay = async () => {
    const tx = await cardPayment(card, closing, s.due > now ? now : s.due, 0);
    // 자동 납부와 같은 id를 쓰므로 이미 있으면 모자란 만큼 더한다.
    const known = data.transactions.find((t) => t.id === tx.id);
    await save("transactions", { ...(known ?? tx), amount: (known?.amount ?? 0) + rest });
  };

  return (
    <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0">
        <div className="flex items-center gap-1 border-b pb-3">
          <Button variant="ghost" size="icon-sm" aria-label="이전 청구서" onClick={() => setClosing(addMonths(closing, -1))}>
            <ChevronLeft />
          </Button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-sm font-medium">{shortDate(s.due)} 결제분</p>
            <p className="text-xs text-muted-foreground">
              {shortDate(s.from || dateIn(closing, 1))}부터 {shortDate(s.to)}까지 이용
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="다음 청구서" onClick={() => setClosing(addMonths(closing, 1))}>
            <ChevronRight />
          </Button>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3 py-4">
          <div>
            <p className={cn("text-xs text-muted-foreground", state === "결제일 지남" && "font-medium text-negative")}>{state}</p>
            <p className="mt-0.5 text-2xl font-semibold">{won(s.total)}원</p>
            {s.paid > 0 && rest > 0 && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {won(s.paid)}원을 냈고 {won(rest)}원이 남았습니다.
              </p>
            )}
          </div>
          {rest > 0 && !open && (
            <Button size="sm" variant="outline" disabled={!card.payAccountId} onClick={pay}>
              {s.paid > 0 ? "나머지도 납부로 기록" : "납부한 것으로 기록"}
            </Button>
          )}
        </div>
        {s.lines.length === 0 ? (
          <Empty>이 기간에 쓴 내역이 없습니다.</Empty>
        ) : (
          <ul className="-mx-2">
            {s.lines.map((line, i) => (
              <li key={i}>
                <button
                  type="button"
                  disabled={!line.tx}
                  onClick={() => line.tx && editTx(line.tx)}
                  className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm outline-none enabled:hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">{line.tx && line.tx.installmentsPaid === null ? shortDate(line.tx.date) : ""}</span>
                  <CategoryIcon id={line.tx?.categoryId ?? null} className="text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{line.tx ? line.tx.payee || categories.get(line.tx.categoryId ?? "")?.name || "내용 없음" : "등록 전 사용액"}</span>
                  {line.tx && (line.tx.installments > 1 || line.tx.installmentsPaid !== null) && (
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {line.tx.installmentsPaid === null && `${won(line.tx.amount)} `}할부 {(line.tx.installmentsPaid ?? 0) + line.part}/{(line.tx.installmentsPaid ?? 0) + line.tx.installments}
                    </span>
                  )}
                  <span className={cn("w-24 shrink-0 text-right tabular-nums", line.amount < 0 && "text-positive")}>{line.amount < 0 ? signed(-line.amount) : won(line.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <aside className="flex flex-col gap-7 lg:border-l lg:pl-8">
        <Target card={card} />
        {card.creditLimit ? (
          <div>
            <p className="mb-2 flex justify-between text-sm">
              <span>한도</span>
              <span className="text-muted-foreground tabular-nums">
                {won(debt)} / {won(card.creditLimit)}
              </span>
            </p>
            <Meter label="한도 사용" value={debt} max={card.creditLimit} />
            <p className="mt-1.5 text-xs text-muted-foreground">{won(Math.max(0, card.creditLimit - debt))}원 더 쓸 수 있습니다.</p>
          </div>
        ) : null}
        <dl className="flex flex-col gap-2 text-sm">
          {[
            ["아직 안 낸 금액", `${won(debt)}원`],
            ["다음 달 이후 할부", `${won(later)}원`],
            ["결제 계좌", accounts.get(card.payAccountId ?? "")?.name ?? "정하지 않음"],
            ["결제일 출금 기록", card.autoPay ? "자동" : "직접"],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="shrink-0 text-muted-foreground">{label}</dt>
              <dd className="truncate tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}

function DebitDetail({ card, month }: { card: Account; month: string }) {
  const { data, accounts } = useLedger();
  const txs = inMonth(data.transactions, month).filter((t) => t.accountId === card.id).sort(newestFirst);
  return (
    <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <Section title={`${monthLabel(month)} 사용`} aside={<span className="tabular-nums">{won(cardUsage(card, data.transactions, month))}원</span>}>
        {txs.length === 0 && <Empty>이 달에 쓴 내역이 없습니다.</Empty>}
        <div className="-mx-2">
          {txs.map((t) => (
            <TxRow key={t.id} tx={t} showDate />
          ))}
        </div>
      </Section>
      <aside className="flex flex-col gap-7 lg:border-l lg:pl-8">
        <Target card={card} />
        <p className="text-sm text-muted-foreground">쓴 돈은 {accounts.get(card.payAccountId ?? "")?.name ?? "연결 계좌"}에서 바로 빠집니다.</p>
      </aside>
    </div>
  );
}
