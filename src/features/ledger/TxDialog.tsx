import { Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Field, ignoreComposingEnter, MoneyInput } from "@/components/form";
import { DateStepper } from "@/components/DatePicker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Tx, TxType } from "@/data/ledger";
import { hangulIncludes } from "@/lib/hangul";
import { TOUCH } from "@/lib/screen";
import { useOnce, useResume } from "@/lib/useUnsaved";
import { cn } from "@/lib/utils";
import { emptyTx } from "./autopost";
import { closingMonth, dueDate, isCredit, nextStatement, splitInstallments } from "./calc";
import { shortDate } from "./dates";
import { won } from "@/lib/money";
import { CategoryIcon } from "./icons";
import { AmountSteps, FrequentPicks } from "./QuickFill";
import { CarryForm, CarryOffer } from "./CarryForm";
import { AccountSelect } from "./parts";
import { sortedCategories, type TxDraft, useLedger } from "./store";

const LAST_ACCOUNT = "ledger-last-account";
const TYPES: [TxType, string][] = [["expense", "지출"], ["income", "수입"], ["transfer", "이체"]];

const splitTags = (text: string) => [...new Set(text.split(/[\s,#]+/).filter(Boolean))];

export function TxDialog() {
  const { draft, editTx, closeTx } = useLedger();
  const unsaved = useRef<TxDraft>(undefined);
  /** 저장하지 않고 닫았다가 다시 연 것 */
  const [resumed, setResumed] = useState<TxDraft>();
  const offerResume = useResume();
  const close = () => {
    const last = unsaved.current;
    const then = closeTx();
    if (!last) return;
    offerResume(() => {
      setResumed(last);
      editTx(last, then);
    });
  };
  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && close()}>
      {/* 바깥을 잘못 눌러 쓰던 내역을 잃지 않게 한다. */}
      <DialogContent className="max-w-xl" aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}>
        {draft &&
          (draft.installmentsPaid != null ? (
            <CarryForm draft={draft} />
          ) : (
            <TxForm key={`${draft.id ?? "new"}${draft === resumed ? ":resumed" : ""}`} draft={draft} resumed={draft === resumed} onChange={(next) => (unsaved.current = next)} />
          ))}
      </DialogContent>
    </Dialog>
  );
}

/** onChange는 저장하지 않은 것이 있으면 그 내용을, 없으면 undefined를 알린다. */
function TxForm({ draft, resumed, onChange }: { draft: TxDraft; resumed: boolean; onChange: (unsaved: TxDraft | undefined) => void }) {
  const { data, accounts, now, pending, save, savedTx, remove, editTx, closeTx } = useLedger();
  const estimated = draft.id !== undefined && pending.has(draft.id);
  const editing = draft.id !== undefined;
  const initial = (): Omit<Tx, "id"> => {
    const last = localStorage.getItem(LAST_ACCOUNT);
    const accountId = last && accounts.get(last)?.archived === false ? last : null;
    return { ...emptyTx(), type: "expense", date: now, amount: 0, accountId, ...draft };
  };
  const [tx, setTx] = useState(initial);
  const [amount, setAmount] = useState<number | null>(tx.amount ? (tx.type === "adjust" ? tx.amount : Math.abs(tx.amount)) : null);
  const [refund, setRefund] = useState(tx.type === "expense" && tx.amount < 0);
  const [tags, setTags] = useState(tx.tags.join(" "));
  const [tried, setTried] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const once = useOnce();
  const written = JSON.stringify([tx, amount, refund, tags]);
  const [saved, setSaved] = useState(resumed ? "" : written);
  useEffect(() => {
    onChange(
      written === saved
        ? undefined
        : {
            ...tx,
            id: draft.id,
            amount: refund && tx.type === "expense" ? -(amount ?? 0) : (amount ?? 0),
            tags: splitTags(tags),
            // 받는 카드를 바꿨으면 어느 청구서인지 저장할 때 다시 정한다.
            statement: draft.toAccountId === tx.toAccountId ? tx.statement : null,
          },
    );
    return () => onChange(undefined);
  }, [written, saved]);
  const set = (patch: Partial<Tx>) => setTx((t) => ({ ...t, ...patch }));

  const account = tx.accountId ? accounts.get(tx.accountId) : undefined;
  const target = tx.toAccountId ? accounts.get(tx.toAccountId) : undefined;
  const credit = isCredit(account) && tx.type === "expense" ? account : null;
  const problem =
    !amount || (tx.type !== "adjust" && amount < 0)
      ? "금액을 입력하세요."
      : !tx.accountId
        ? "계좌나 카드를 고르세요."
        : tx.type === "transfer" && !tx.toAccountId
          ? "받는 계좌를 고르세요."
          : tx.type === "transfer" && tx.toAccountId === tx.accountId
            ? "보내는 계좌와 받는 계좌가 같습니다."
            : null;

  const submit = async (again: boolean) => {
    setTried(true);
    if (problem || !amount) return;
    // 카드로 보낸 이체가 어느 청구서의 납부인지는 처음 기록할 때 정한다.
    const statement =
      tx.type === "transfer" && isCredit(target)
        ? tx.statement && draft.toAccountId === tx.toAccountId
          ? tx.statement
          : nextStatement(target, tx.date)
        : null;
    const row: Tx = {
      ...tx,
      id: draft.id ?? crypto.randomUUID(),
      amount: refund && tx.type === "expense" ? -amount : amount,
      toAccountId: tx.type === "transfer" ? tx.toAccountId : null,
      categoryId: tx.type === "transfer" || tx.type === "adjust" ? null : tx.categoryId,
      installments: credit ? tx.installments : 1,
      payee: tx.payee.trim(),
      memo: tx.memo.trim(),
      tags: splitTags(tags),
      statement,
      // 금액을 보고 저장했으니 확인한 것이다.
      confirmed: tx.recurringId !== null,
      createdAt: draft.createdAt ?? Date.now(),
    };
    if (!(await save("transactions", row))) return;
    savedTx(row);
    if (tx.accountId) localStorage.setItem(LAST_ACCOUNT, tx.accountId);
    if (!again) return closeTx();
    toast.success(`${row.payee || "내역"} ${won(row.amount)}원을 기록했습니다.`);
    const next = { ...emptyTx(), type: tx.type, date: tx.date, amount: 0, accountId: tx.accountId };
    setTx(next);
    setSaved(JSON.stringify([next, null, false, ""]));
    setAmount(null);
    setRefund(false);
    setTags("");
    setTried(false);
    amountRef.current?.focus();
  };

  const del = async () => {
    const row = data.transactions.find((t) => t.id === draft.id);
    if (!row || !(await remove("transactions", row.id))) return;
    closeTx();
    toast("내역을 삭제했습니다.", { action: { label: "되돌리기", onClick: () => void save("transactions", row) } });
  };

  const firstPart = credit && amount ? splitInstallments(refund ? -amount : amount, tx.installments)[0] : 0;

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onKeyDown={ignoreComposingEnter}
      onSubmit={(e) => {
        e.preventDefault();
        void once(() => submit(false));
      }}
    >
      <DialogTitle>{tx.type === "adjust" ? "잔액 보정" : editing ? "내역 고치기" : "내역 추가"}</DialogTitle>
      {tx.type !== "adjust" && (
        <Tabs value={tx.type} onValueChange={(v) => set({ type: v as TxType, categoryId: null })}>
          <TabsList className="w-full">
            {TYPES.map(([id, label]) => (
              <TabsTrigger key={id} value={id} className="flex-1">
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}

      <Field label={estimated ? "실제 금액" : "금액"} htmlFor="tx-amount" hint={estimated ? "지금은 예상 금액입니다. 저장하면 확인한 금액이 됩니다." : undefined}>
        <MoneyInput id="tx-amount" ref={amountRef} autoFocus inputMode={TOUCH ? "numeric" : "text"} value={amount} onChange={setAmount} className="h-11 text-xl font-semibold md:text-xl" />
        {TOUCH && tx.type !== "adjust" && <AmountSteps value={amount} onChange={setAmount} />}
      </Field>
      {!editing && tx.type !== "adjust" && !draft.payee && <FrequentPicks type={tx.type} onPick={set} />}
      <Field label="날짜" htmlFor="tx-date">
        <DateStepper id="tx-date" label="날짜" value={tx.date} onChange={(date) => set({ date })} />
      </Field>

      {tx.type === "transfer" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="보내는 계좌" htmlFor="tx-from">
            <AccountSelect id="tx-from" value={tx.accountId} onChange={(accountId) => set({ accountId })} filter={(a) => a.kind !== "debit"} />
          </Field>
          <Field label="받는 계좌" htmlFor="tx-to">
            <AccountSelect id="tx-to" value={tx.toAccountId} onChange={(toAccountId) => set({ toAccountId })} filter={(a) => a.kind !== "debit"} />
          </Field>
          <Field label="내용" htmlFor="tx-payee" className="sm:col-span-2">
            <Input id="tx-payee" value={tx.payee} onChange={(e) => set({ payee: e.target.value })} placeholder="적금, 카드값 등" autoComplete="off" />
          </Field>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="내용" htmlFor="tx-payee">
            <PayeeInput tx={tx} onChange={set} />
          </Field>
          <Field label={tx.type === "income" ? "받은 계좌" : tx.type === "adjust" ? "계좌" : "계좌나 카드"} htmlFor="tx-account">
            <AccountSelect id="tx-account" value={tx.accountId} onChange={(accountId) => set({ accountId })} filter={tx.type === "income" ? (a) => a.kind !== "debit" : undefined} />
          </Field>
        </div>
      )}

      {(tx.type === "expense" || tx.type === "income") && (
        <Field label="분류">
          <CategoryPicker kind={tx.type} value={tx.categoryId} onChange={(categoryId) => set({ categoryId })} />
        </Field>
      )}

      {credit && (
        <Field
          label="할부"
          htmlFor="tx-installments"
          hint={`${shortDate(dueDate(credit, closingMonth(credit, tx.date)))}에 ${won(firstPart)}원${tx.installments > 1 ? `부터 ${tx.installments}번 나눠` : ""} 청구됩니다.`}
        >
          <Select value={String(tx.installments)} onValueChange={(v) => set({ installments: Number(v) })}>
            <SelectTrigger id="tx-installments" className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24, 36, tx.installments])].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n === 1 ? "일시불" : `${n}개월`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="메모" htmlFor="tx-memo">
          <Input id="tx-memo" value={tx.memo} onChange={(e) => set({ memo: e.target.value })} autoComplete="off" />
        </Field>
        <Field label="태그" htmlFor="tx-tags">
          <Input id="tx-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="띄어쓰기로 구분" autoComplete="off" />
        </Field>
      </div>

      {(tx.type === "expense" || tx.type === "income") && (
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {tx.type === "expense" && (
            <label className="flex items-center gap-2">
              <Checkbox checked={refund} onCheckedChange={(v) => setRefund(v === true)} /> 환불·취소
            </label>
          )}
          <label className="flex items-center gap-2">
            <Checkbox checked={tx.excluded} onCheckedChange={(v) => set({ excluded: v === true })} /> 통계와 예산에서 빼기
          </label>
        </div>
      )}

      {account && tx.date < account.openedOn && (
        <p className="text-xs text-muted-foreground">
          {account.name}의 기준일({shortDate(account.openedOn)}) 전이라 잔액은 바뀌지 않고 통계에만 들어갑니다.
        </p>
      )}
      {credit && !refund && amount && amount > 0 && tx.installments > 1 && tx.date < credit.openedOn && (
        <CarryOffer
          card={credit}
          tx={tx}
          amount={amount}
          onPick={(rest) => editTx({ ...tx, id: draft.id, ...rest })}
        />
      )}

      <div className="flex items-center gap-2 border-t pt-4 max-md:sticky max-md:-bottom-5 max-md:z-10 max-md:-mx-5 max-md:-mb-5 max-md:bg-popover max-md:px-5 max-md:py-3">
        {editing && (
          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={del}>
            <Trash2 /> 삭제
          </Button>
        )}
        <p role="alert" className="min-w-0 flex-1 truncate text-right text-sm text-destructive">
          {tried && problem}
        </p>
        {!editing && (
          <Button type="button" variant="outline" size="sm" onClick={() => void once(() => submit(true))}>
            저장하고 계속
          </Button>
        )}
        <Button type="submit" size="sm">
          저장
        </Button>
      </div>
    </form>
  );
}

/** 전에 쓴 가맹점을 고르면 그때의 분류와 계좌까지 채운다. */
function PayeeInput({ tx, onChange }: { tx: Omit<Tx, "id">; onChange: (patch: Partial<Tx>) => void }) {
  const { data, accounts, categories } = useLedger();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const known = useMemo(() => {
    const latest = new Map<string, Tx>();
    for (const t of data.transactions) {
      if (t.type !== tx.type || !t.payee) continue;
      const seen = latest.get(t.payee);
      if (!seen || seen.date < t.date) latest.set(t.payee, t);
    }
    return [...latest.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [data.transactions, tx.type]);
  const query = tx.payee.trim();
  const list = open ? known.filter((t) => t.payee !== query && (!query || hangulIncludes(t.payee, query))).slice(0, 6) : [];

  const fill = (t: Tx) => {
    onChange({
      payee: t.payee,
      categoryId: t.categoryId && categories.has(t.categoryId) ? t.categoryId : null,
      ...(t.accountId && accounts.get(t.accountId)?.archived === false ? { accountId: t.accountId } : {}),
    });
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative">
      <Input
        id="tx-payee"
        role="combobox"
        aria-expanded={list.length > 0}
        aria-controls="tx-payee-list"
        aria-activedescendant={active >= 0 ? `tx-payee-${active}` : undefined}
        autoComplete="off"
        placeholder={tx.type === "income" ? "회사, 보낸 사람" : "가게, 쓴 곳"}
        value={tx.payee}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          const same = known.find((t) => t.payee === query);
          if (same && !tx.categoryId && same.categoryId && categories.has(same.categoryId)) onChange({ categoryId: same.categoryId });
        }}
        onChange={(e) => {
          onChange({ payee: e.target.value });
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || list.length === 0) return;
          if (e.key === "ArrowDown") setActive((i) => Math.min(list.length - 1, i + 1));
          else if (e.key === "ArrowUp") setActive((i) => Math.max(-1, i - 1));
          else if (e.key === "Enter" && list[active]) fill(list[active]);
          else if (e.key === "Escape") {
            setOpen(false);
            e.stopPropagation();
          } else return;
          e.preventDefault();
        }}
      />
      {list.length > 0 && (
        <ul id="tx-payee-list" role="listbox" className="absolute inset-x-0 top-full z-10 mt-1 rounded-lg border bg-popover p-1 shadow-lg">
          {list.map((t, i) => (
            <li
              key={t.id}
              id={`tx-payee-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => {
                e.preventDefault();
                fill(t);
              }}
              className={cn("flex h-8 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent", i === active && "bg-accent")}
            >
              <CategoryIcon id={t.categoryId} className="text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{t.payee}</span>
              <span className="truncate text-xs text-muted-foreground">{accounts.get(t.accountId ?? "")?.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CategoryPicker({ kind, value, onChange }: { kind: "expense" | "income"; value: string | null; onChange: (id: string | null) => void }) {
  const { data, categories } = useLedger();
  const root = value ? (categories.get(value)?.parentId ?? value) : null;
  const children = root ? sortedCategories(data, kind, root) : [];
  const chip = (id: string, label: string, on: boolean, icon: boolean) => (
    <button
      key={id}
      type="button"
      aria-pressed={on}
      onClick={() => onChange(id)}
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
        on ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground",
      )}
    >
      {icon && <CategoryIcon id={id} className={on ? "text-primary" : undefined} />}
      {label}
    </button>
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">{sortedCategories(data, kind).map((c) => chip(c.id, c.name, c.id === root, true))}</div>
      {children.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-l-2 border-primary/30 pl-3">
          {chip(root!, "전체", value === root, false)}
          {children.map((c) => chip(c.id, c.name, c.id === value, false))}
        </div>
      )}
    </div>
  );
}

