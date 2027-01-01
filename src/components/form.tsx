import { useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { evalAmount, won } from "@/lib/money";
import { cn } from "@/lib/utils";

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
export const ignoreComposingEnter = (e: KeyboardEvent) => {
  if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
};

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
