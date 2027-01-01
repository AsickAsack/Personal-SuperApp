import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Slide } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Account, Tx } from "@/data/ledger";
import { cn } from "@/lib/utils";
import { addMonths, monthLabel, monthOf } from "./dates";
import { evalAmount, signed, won } from "./format";
import { ACCOUNT_KINDS } from "./icons";
import { useLedger, visibleAccounts } from "./store";

export function MonthPicker() {
  const { month, setMonth, now } = useLedger();
  return (
    <div className="flex items-center">
      <Button variant="ghost" size="icon-sm" aria-label="이전 달" onClick={() => setMonth(addMonths(month, -1))}>
        <ChevronLeft />
      </Button>
      <span className="min-w-24 text-center text-sm font-medium tabular-nums">{monthLabel(month)}</span>
      <Button variant="ghost" size="icon-sm" aria-label="다음 달" onClick={() => setMonth(addMonths(month, 1))}>
        <ChevronRight />
      </Button>
      {month !== monthOf(now) && (
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setMonth(monthOf(now))}>
          이번 달
        </Button>
      )}
    </div>
  );
}

/** 스크롤되는 본문. 넓은 창에서도 표의 이름과 금액이 멀어지지 않게 폭을 제한한다. 달을 넘기면 그 방향으로 밀려 들어온다. */
export function Body({ children, className }: { children: ReactNode; className?: string }) {
  const { month } = useLedger();
  return (
    <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto">
      <Slide value={month} className={cn("mx-auto w-full max-w-5xl px-4 pt-4 pb-16 @3xl/main:px-8", className)}>
        {children}
      </Slide>
    </div>
  );
}

export function Section({ title, aside, children, className }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {aside && <div className="text-sm text-muted-foreground [&>button]:-mr-3">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-3 text-sm text-muted-foreground">
      <p>{children}</p>
      {action}
    </div>
  );
}

export function TxAmount({ tx, className }: { tx: Tx; className?: string }) {
  const plus = tx.type === "income" || (tx.type === "expense" && tx.amount < 0) || (tx.type === "adjust" && tx.amount > 0);
  const text = tx.type === "income" ? signed(tx.amount) : tx.type === "adjust" ? signed(tx.amount) : tx.amount < 0 ? signed(-tx.amount) : won(tx.amount);
  return (
    <span className={cn("tabular-nums", plus && "text-positive", tx.type === "transfer" && "text-muted-foreground", tx.excluded && tx.installmentsPaid === null && "text-muted-foreground line-through decoration-1", className)}>
      {text}
    </span>
  );
}

/** 얼마나 찼는지 보여주는 막대. 80%부터 주의, 100%를 넘으면 초과 색. 상태는 옆의 글자로도 알려야 한다. */
export function Meter({ value, max, mark, plain, label, className }: { value: number; max: number; mark?: number; plain?: boolean; label: string; className?: string }) {
  const ratio = max > 0 ? value / max : 0;
  const color = plain ? "var(--primary)" : ratio > 1 ? "var(--negative)" : ratio >= 0.8 ? "var(--tag-yellow)" : "var(--primary)";
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(max, Math.max(0, value))}
      className={cn("relative h-1.5 rounded-full", className)}
      style={{ background: `color-mix(in oklch, ${color} 18%, transparent)` }}
    >
      <div className="h-full animate-grow rounded-full transition-[width,background-color] duration-300 ease-soft" style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%`, background: color }} />
      {mark !== undefined && <div aria-hidden className="absolute -inset-y-1 w-px bg-foreground/60" style={{ left: `${mark * 100}%` }} />}
    </div>
  );
}

/** 계산식과 만 단위를 받는 금액 칸. 칸을 벗어나면 계산 결과로 바뀐다. */
export function MoneyInput({ value, onChange, className, ...props }: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & { value: number | null; onChange: (value: number | null) => void }) {
  const [text, setText] = useState(value === null ? "" : won(value));
  const parsed = evalAmount(text);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== parsed) setText(value === null ? "" : won(value));
  }
  const invalid = text.trim() !== "" && parsed === null;
  return (
    <Input
      inputMode="text"
      autoComplete="off"
      placeholder="0"
      aria-invalid={invalid || undefined}
      className={cn("text-right tabular-nums", className)}
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        // 숫자만 칠 때는 바로 쉼표를 넣어 준다.
        const next = /^\d[\d,]*$/.test(raw) ? won(Number(raw.replaceAll(",", ""))) : raw;
        setText(next);
        setSeen(evalAmount(next));
        onChange(evalAmount(next));
      }}
      onBlur={() => parsed !== null && setText(won(parsed))}
      {...props}
    />
  );
}

const NONE = "none";
export function AccountSelect(props: { value: string | null; onChange: (id: string | null) => void; filter?: (a: Account) => boolean; id?: string; placeholder?: string; className?: string; clearable?: string }) {
  const { data } = useLedger();
  const list = visibleAccounts(data).filter(props.filter ?? (() => true));
  const current = data.accounts.find((a) => a.id === props.value);
  if (current && !list.includes(current)) list.push(current);
  const groups = [...new Set(Object.values(ACCOUNT_KINDS).map((k) => k.group))]
    .map((group) => ({ group, accounts: list.filter((a) => ACCOUNT_KINDS[a.kind].group === group) }))
    .filter((g) => g.accounts.length > 0);
  return (
    <Select value={props.value ?? (props.clearable ? NONE : "")} onValueChange={(v) => props.onChange(v === NONE ? null : v)}>
      <SelectTrigger id={props.id} className={props.className}>
        <SelectValue placeholder={props.placeholder ?? "고르기"} />
      </SelectTrigger>
      <SelectContent>
        {props.clearable && <SelectItem value={NONE}>{props.clearable}</SelectItem>}
        {groups.map(({ group, accounts }) => (
          <SelectGroup key={group}>
            <SelectLabel>{group}</SelectLabel>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** 한글 조합을 끝내는 엔터가 창을 저장해 버리지 않게 막는다. */
export const ignoreComposingEnter = (e: React.KeyboardEvent) => {
  if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
};
