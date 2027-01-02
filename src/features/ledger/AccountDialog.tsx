import { useState } from "react";
import { Field, ignoreComposingEnter, MoneyInput } from "@/components/form";
import { DatePicker } from "@/components/DatePicker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Account, AccountKind } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { emptyTx } from "./autopost";
import { dueDate, isCredit, isDebt } from "./calc";
import { dateIn, monthOf, shortDate } from "./dates";
import { signed, won } from "@/lib/money";
import { ACCOUNT_KINDS } from "./icons";
import { AccountSelect } from "./parts";
import { useLedger } from "./store";

const OPENING: Partial<Record<AccountKind, string>> = {
  credit: "아직 결제하지 않은 사용액",
  loan: "남은 빚",
  invest: "현재 평가액",
  property: "현재 가치",
};
const funding = (a: Account) => a.kind === "bank" || a.kind === "cash" || a.kind === "savings";

export function AccountDialog({ account, kind, onClose }: { account?: Account; kind?: AccountKind; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}>
        <AccountForm account={account} kind={kind} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function AccountForm({ account, kind, onClose }: { account?: Account; kind?: AccountKind; onClose: () => void }) {
  const { data, now, save } = useLedger();
  const [row, setRow] = useState<Account>(
    () =>
      account ?? {
        id: crypto.randomUUID(), name: "", kind: kind ?? "bank", openingBalance: 0, openedOn: now, memo: "",
        sort: data.accounts.length, archived: false, inTotal: true, payAccountId: null, closingDay: 31, payDay: 14,
        autoPay: true, creditLimit: null, monthlyTarget: null,
      },
  );
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<Account>) => setRow((r) => ({ ...r, ...patch }));
  const sign = isDebt(row) ? -1 : 1;
  const credit = row.kind === "credit";
  const debit = row.kind === "debit";
  const problem = !row.name.trim() ? "이름을 입력하세요." : debit && !row.payAccountId ? "연결 계좌를 고르세요." : null;

  const submit = async () => {
    setTried(true);
    if (problem) return;
    const clean: Account = {
      ...row,
      name: row.name.trim(),
      openingBalance: debit ? 0 : row.openingBalance,
      payAccountId: credit || debit ? row.payAccountId : null,
      closingDay: credit ? row.closingDay : null,
      payDay: credit ? row.payDay : null,
      autoPay: credit && row.autoPay && row.payAccountId !== null,
      creditLimit: credit ? row.creditLimit : null,
      monthlyTarget: credit || debit ? row.monthlyTarget : null,
    };
    if (await save("accounts", clean)) onClose();
  };

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onKeyDown={ignoreComposingEnter}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <DialogTitle>{account ? `${account.name} 고치기` : "자산이나 카드 추가"}</DialogTitle>
      {!account && (
        <div role="group" aria-label="종류" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {(Object.keys(ACCOUNT_KINDS) as AccountKind[]).map((k) => {
            const { label, icon: Icon } = ACCOUNT_KINDS[k];
            const on = row.kind === k;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => set({ kind: k, openingBalance: Math.abs(row.openingBalance) * (k === "credit" || k === "loan" ? -1 : 1) })}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-md border px-2.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("size-4 shrink-0", on && "text-primary")} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      )}
      <Field label="이름" htmlFor="ac-name">
        <Input id="ac-name" autoFocus autoComplete="off" value={row.name} onChange={(e) => set({ name: e.target.value })} placeholder={credit || debit ? "카드 이름" : "은행이나 상품 이름"} />
      </Field>

      {(credit || debit) && (
        <Field label={credit ? "결제 계좌" : "연결 계좌"} htmlFor="ac-pay" hint={debit ? "체크카드로 쓴 돈은 이 계좌에서 바로 빠집니다." : undefined}>
          <AccountSelect id="ac-pay" value={row.payAccountId} onChange={(payAccountId) => set({ payAccountId })} filter={funding} clearable={credit ? "정하지 않음" : undefined} />
        </Field>
      )}
      {credit && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="이용기간 마감일" htmlFor="ac-closing">
              <DaySelect id="ac-closing" value={row.closingDay ?? 31} onChange={(closingDay) => set({ closingDay })} />
            </Field>
            <Field label="결제일" htmlFor="ac-due">
              <DaySelect id="ac-due" value={row.payDay ?? 14} onChange={(payDay) => set({ payDay })} />
            </Field>
          </div>
          {isCredit(row) && (
            <p className="-mt-2 text-xs text-muted-foreground">
              {shortDate(dateIn(monthOf(now), row.closingDay))}까지 쓴 돈이 {shortDate(dueDate(row, monthOf(now)))}에 빠져나갑니다. 카드사 앱의 결제일별 이용기간과 맞춰 주세요.
            </p>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={row.autoPay && row.payAccountId !== null} disabled={!row.payAccountId} onCheckedChange={(v) => set({ autoPay: v === true })} />
            결제일에 카드 대금 출금을 자동으로 기록
          </label>
        </>
      )}
      {(credit || debit) && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="월 실적 기준" htmlFor="ac-target">
            <MoneyInput id="ac-target" value={row.monthlyTarget} onChange={(monthlyTarget) => set({ monthlyTarget })} placeholder="없음" />
          </Field>
          {credit && (
            <Field label="카드 한도" htmlFor="ac-limit">
              <MoneyInput id="ac-limit" value={row.creditLimit} onChange={(creditLimit) => set({ creditLimit })} placeholder="없음" />
            </Field>
          )}
        </div>
      )}
      {!debit && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={account ? "기준일의 잔액" : (OPENING[row.kind] ?? "현재 잔액")} htmlFor="ac-open">
            <MoneyInput id="ac-open" value={row.openingBalance * sign || null} onChange={(v) => set({ openingBalance: (v ?? 0) * sign })} />
          </Field>
          <Field label="기준일" htmlFor="ac-since">
            <DatePicker className="touch:h-10" id="ac-since" label="기준일" value={row.openedOn} onChange={(openedOn) => set({ openedOn })} presets={[{ label: "오늘", pick: () => set({ openedOn: now }) }, { label: "이번 달 1일", pick: () => set({ openedOn: dateIn(monthOf(now), 1) }) }]} />
          </Field>
          <p className="col-span-2 -mt-1 text-xs text-muted-foreground">기준일부터 적은 내역이 이 금액에 더해지고 빠집니다.</p>
        </div>
      )}
      <Field label="메모" htmlFor="ac-memo">
        <Input id="ac-memo" value={row.memo} onChange={(e) => set({ memo: e.target.value })} autoComplete="off" />
      </Field>
      {!debit && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={row.inTotal} onCheckedChange={(v) => set({ inTotal: v === true })} /> 순자산에 넣기
        </label>
      )}
      <div className="flex items-center justify-end gap-3 border-t pt-4 max-md:sticky max-md:-bottom-5 max-md:z-10 max-md:-mx-5 max-md:-mb-5 max-md:bg-popover max-md:px-5 max-md:py-3">
        <p role="alert" className="text-sm text-destructive">
          {tried && problem}
        </p>
        <Button type="submit" size="sm">
          저장
        </Button>
      </div>
    </form>
  );
}

function DaySelect({ id, value, onChange }: { id: string; value: number; onChange: (day: number) => void }) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
          <SelectItem key={d} value={String(d)}>
            {d === 31 ? "말일" : `${d}일`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** 실제 잔액이나 평가액을 적으면 차이만큼 보정 내역을 남긴다. 수입과 지출에는 들어가지 않는다. */
export function AdjustDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const { balances, now, save } = useLedger();
  const sign = isDebt(account) ? -1 : 1;
  const balance = balances.get(account.id) ?? 0;
  const [value, setValue] = useState<number | null>(balance * sign);
  const delta = value === null ? 0 : value * sign - balance;
  const valued = account.kind === "invest" || account.kind === "property";
  const submit = async () => {
    if (value === null) return;
    if (
      delta === 0 ||
      (await save("transactions", {
        ...emptyTx(), id: crypto.randomUUID(), type: "adjust", date: now, amount: delta, accountId: account.id, payee: valued ? "평가액 변경" : "잔액 맞추기",
      }))
    ) {
      onClose();
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>
          {account.name} {valued ? "평가액 바꾸기" : "잔액 맞추기"}
        </DialogTitle>
        <DialogDescription>오늘 실제 금액을 적으면 차이만큼 보정 내역이 남습니다. 수입과 지출 통계에는 들어가지 않습니다.</DialogDescription>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field label={isDebt(account) ? "남은 빚" : valued ? "평가액" : "실제 잔액"} htmlFor="adjust" hint={`가계부 기록 ${won(balance * sign)}원, 차이 ${signed(delta * sign)}원`}>
            <MoneyInput id="adjust" autoFocus value={value} onChange={setValue} className="h-11 text-xl font-semibold md:text-xl" />
          </Field>
          <Button type="submit" size="sm" className="self-end" disabled={value === null}>
            저장
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
