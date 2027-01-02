import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { navigate } from "@/app/router";
import { Field, ignoreComposingEnter, MoneyInput } from "@/components/form";
import { Exit } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Tx } from "@/data/ledger";
import { AccountDialog } from "./AccountDialog";
import { emptyTx } from "./autopost";
import { carryChoices, closingMonth, type CreditCard, cycleStart, dueDate, isCredit, nextStatement, splitInstallments, statements } from "./calc";
import { addMonths, fullDate, shortDate } from "./dates";
import { won } from "@/lib/money";
import { AccountSelect } from "./parts";
import { type TxDraft, useLedger, visibleAccounts } from "./store";
import { useOnce } from "@/lib/useUnsaved";
import { CategoryPicker } from "./TxDialog";

const COUNTS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 20, 24, 30, 36, 48, 60];

/** 앱에 적기 전부터 갚던 카드 할부를 남은 돈과 남은 횟수로 적는다. 지출과 예산에는 들어가지 않고 카드 청구서와 빚에만 들어간다. */
export function CarryForm({ draft }: { draft: TxDraft }) {
  const { data, accounts, now, save, remove, closeTx } = useLedger();
  const cards = visibleAccounts(data).filter(isCredit);
  const [adding, setAdding] = useState(false);
  const once = useOnce();
  const [cardId, setCardId] = useState(draft.accountId ?? null);
  const [name, setName] = useState(draft.payee ?? "");
  const [categoryId, setCategoryId] = useState(draft.categoryId ?? null);
  const [left, setLeft] = useState(draft.installments ?? 6);
  const [total, setTotal] = useState(draft.installments ? draft.installments + draft.installmentsPaid! : 12);
  // 나누어떨어지지 않는 남은 돈을 매달 금액으로 바꾸면 1원 단위가 달라진다.
  const [unit, setUnit] = useState<"month" | "rest">(draft.amount && draft.amount % draft.installments! !== 0 ? "rest" : "month");
  const [money, setMoney] = useState<number | null>(draft.amount ? (unit === "rest" ? draft.amount : draft.amount / draft.installments!) : null);
  const [picked, setPicked] = useState<string | null>(null);
  const [included, setIncluded] = useState(false);
  const [tried, setTried] = useState(false);

  const found = accounts.get(cardId ?? "") ?? (cards.length === 1 ? cards[0] : undefined);
  const card = isCredit(found) ? found : undefined;
  const others = data.transactions.filter((t) => t.id !== draft.id);
  const choices = card ? carryChoices(card, others, now) : [];
  // 고칠 때는 이미 지난 첫 결제도 그대로 둘 수 있어야 한다.
  const kept = card && draft.date && draft.date >= card.openedOn && draft.accountId === card.id ? closingMonth(card, draft.date) : null;
  if (kept && !choices.includes(kept)) choices.unshift(kept);
  const first = picked && choices.includes(picked) ? picked : (kept ?? choices[0]);
  const amount = money ? (unit === "month" ? money * left : money) : 0;
  const parts = amount > 0 ? splitInstallments(amount, left) : [];

  // 카드를 등록할 때 적은 사용액에 이 할부가 이미 들어 있으면 그만큼 빼야 두 번 세지 않는다.
  const opening = card && card.openingBalance < 0 ? statements(card, others).get(nextStatement(card, card.openedOn)) : undefined;
  const overlap = card && draft.id === undefined && opening && opening.paid === 0 && amount > 0 && -card.openingBalance >= amount;
  const inOpening = card && choices[0] > nextStatement(card, now) && opening && opening.due >= now ? opening : undefined;

  const problem = !name.trim() ? "이름을 입력하세요." : !card ? "카드를 고르세요." : amount <= 0 ? "금액을 입력하세요." : null;

  const submit = async () => {
    setTried(true);
    if (problem || !card) return;
    const from = cycleStart(card, first);
    const opens = closingMonth(card, card.openedOn) > first ? from : card.openedOn;
    const row: Tx = {
      ...emptyTx(),
      ...draft,
      id: draft.id ?? crypto.randomUUID(),
      type: "expense",
      date: from > opens ? from : opens,
      amount,
      accountId: card.id,
      categoryId,
      payee: name.trim(),
      installments: left,
      installmentsPaid: total - left,
      excluded: true,
    };
    if (!(await save("transactions", row))) return;
    const openingBalance = card.openingBalance + (overlap && included ? amount : 0);
    if (opens !== card.openedOn || openingBalance !== card.openingBalance) await save("accounts", { ...card, openedOn: opens, openingBalance });
    closeTx();
  };

  const del = async () => {
    const row = data.transactions.find((t) => t.id === draft.id);
    if (!row || !(await remove("transactions", row.id))) return;
    closeTx();
    toast("할부를 삭제했습니다.", { action: { label: "되돌리기", onClick: () => void save("transactions", row) } });
  };

  if (cards.length === 0 && !card) {
    return (
      <div className="flex flex-col items-start gap-4">
        <DialogTitle>쓰던 할부 등록</DialogTitle>
        <p className="text-sm text-muted-foreground">할부가 청구되는 신용카드를 먼저 등록해 주세요. 결제일마다 얼마가 빠져나가는지 함께 계산합니다.</p>
        <Button size="sm" onClick={() => setAdding(true)}>신용카드 추가</Button>
        <NotCard onPick={closeTx} />
        <Exit>{adding && <AccountDialog kind="credit" onClose={() => setAdding(false)} />}</Exit>
      </div>
    );
  }

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onKeyDown={ignoreComposingEnter}
      onSubmit={(e) => {
        e.preventDefault();
        void once(submit);
      }}
    >
      <DialogTitle>{draft.id ? "쓰던 할부 고치기" : "쓰던 할부 등록"}</DialogTitle>
      <div className="grid grid-cols-2 gap-3">
        <Field label="무엇을 샀나" htmlFor="ci-name" className="max-sm:col-span-2">
          <Input id="ci-name" autoFocus autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="노트북, 냉장고" />
        </Field>
        <Field label="카드" htmlFor="ci-card" className="max-sm:col-span-2">
          <AccountSelect id="ci-card" value={card?.id ?? null} onChange={setCardId} filter={isCredit} />
        </Field>
        <Field label="전체 할부" htmlFor="ci-total">
          <Count
            id="ci-total"
            value={total}
            options={COUNTS}
            suffix="개월"
            onChange={(n) => {
              setTotal(n);
              setLeft((l) => Math.min(l, n));
            }}
          />
        </Field>
        <Field label="앞으로 낼 횟수" htmlFor="ci-left">
          <Count id="ci-left" value={left} options={Array.from({ length: total }, (_, i) => i + 1)} suffix="번" onChange={setLeft} />
        </Field>
      </div>
      <div className="flex flex-col gap-1.5">
        <div role="group" aria-label="금액 종류" className="flex gap-1">
          {([["month", "매달 내는 금액"], ["rest", "남은 금액 전부"]] as const).map(([id, label]) => (
            <Button key={id} type="button" size="xs" variant={unit === id ? "secondary" : "ghost"} aria-pressed={unit === id} className="touch:h-9" onClick={() => setUnit(id)}>
              {label}
            </Button>
          ))}
        </div>
        <MoneyInput aria-label={unit === "month" ? "매달 내는 금액" : "남은 금액 전부"} value={money} onChange={setMoney} className="h-11 text-xl font-semibold md:text-xl" />
      </div>
      {card && (
        <Field
          label="다음에 낼 날"
          htmlFor="ci-first"
          hint={inOpening && `${shortDate(inOpening.due)}에 낼 돈은 카드에 적은 "아직 결제하지 않은 사용액"으로 이미 계산하고 있어, 그다음 결제부터 적습니다.`}
        >
          <Select value={first} onValueChange={setPicked}>
            <SelectTrigger id="ci-first" className="sm:w-1/2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map((c) => (
                <SelectItem key={c} value={c}>
                  {fullDate(dueDate(card, c), now)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <Field label="분류">
        <CategoryPicker kind="expense" value={categoryId} onChange={setCategoryId} />
      </Field>
      {overlap && (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={included} onCheckedChange={(v) => setIncluded(v === true)} />
          <span>
            카드에 적은 사용액 {won(-card.openingBalance)}원에 이 할부가 이미 들어 있습니다
            <span className="block text-xs text-muted-foreground">켜면 그 사용액에서 {won(amount)}원을 빼서 두 번 세지 않습니다.</span>
          </span>
        </label>
      )}
      {card && parts.length > 0 && (
        <p className="rounded-md bg-muted px-3 py-2.5 text-sm tabular-nums" aria-live="polite">
          {total > left && `${total}개월 중 ${total - left}번 냈습니다. `}
          {left > 1 ? `${fullDate(dueDate(card, first), now)}부터 매달 ${won(parts[1])}원씩 ${left}번` : `${fullDate(dueDate(card, first), now)}에 ${won(parts[0])}원 한 번`} 더 내면 끝납니다.
          <span className="mt-0.5 block text-xs text-muted-foreground">
            남은 돈 {won(amount)}원, {fullDate(dueDate(card, addMonths(first, left - 1)), now)}에 마지막 결제. 이미 산 것이라 이번 달 지출과 예산에는 넣지 않습니다.
          </span>
        </p>
      )}
      {!draft.id && <NotCard onPick={closeTx} />}
      <div className="flex items-center gap-2 border-t pt-4 max-md:sticky max-md:-bottom-5 max-md:z-10 max-md:-mx-5 max-md:-mb-5 max-md:bg-popover max-md:px-5 max-md:py-3">
        {draft.id && (
          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={del}>
            <Trash2 /> 삭제
          </Button>
        )}
        <p role="alert" className="min-w-0 flex-1 truncate text-right text-sm text-destructive">
          {tried && problem}
        </p>
        <Button type="submit" size="sm">
          저장
        </Button>
      </div>
    </form>
  );
}

function NotCard({ onPick }: { onPick: () => void }) {
  return (
    <p className="text-xs text-muted-foreground">
      휴대폰 기기값처럼 카드 할부가 아니면{" "}
      <button
        type="button"
        className="underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => {
          onPick();
          navigate("ledger", "recurring");
        }}
      >
        고정 내역
      </button>
      에서 끝나는 날을 정해 적어 주세요.
    </p>
  );
}

function Count({ id, value, options, suffix, onChange }: { id: string; value: number; options: number[]; suffix: string; onChange: (n: number) => void }) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {[...new Set([...options, value])].sort((a, b) => a - b).map((n) => (
          <SelectItem key={n} value={String(n)}>
            {n}
            {suffix}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** 카드를 등록하기 전에 산 할부를 보통 지출로 적으려 할 때, 남은 회차만 등록하도록 안내한다. */
export function CarryOffer({ card, tx, amount, onPick }: { card: CreditCard; tx: Pick<Tx, "date" | "installments">; amount: number; onPick: (rest: Pick<Tx, "amount" | "installments" | "installmentsPaid">) => void }) {
  const { now } = useLedger();
  const first = closingMonth(card, tx.date);
  const rest = splitInstallments(amount, tx.installments).filter((_, i) => dueDate(card, addMonths(first, i)) >= now);
  if (rest.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2.5 text-sm">
      <span>이 할부는 아직 {rest.length}번 남았습니다. 남은 것만 카드 청구서에 넣을 수 있습니다.</span>
      <Button type="button" variant="outline" size="sm" onClick={() => onPick({ amount: rest.reduce((s, n) => s + n, 0), installments: rest.length, installmentsPaid: tx.installments - rest.length })}>
        쓰던 할부로 등록
      </Button>
    </div>
  );
}
