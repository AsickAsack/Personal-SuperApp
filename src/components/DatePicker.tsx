import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { MonthGrid } from "@/components/MonthGrid";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addDays, formatDay, today, type Day } from "@/lib/dates";
import { cn } from "@/lib/utils";

const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

interface Props {
  value: Day | null;
  onChange: (day: Day) => void;
  label: string;
  id?: string;
  placeholder?: string;
  min?: Day;
  /** 달력 아래에 두는 바로 고르기 */
  presets?: { label: string; pick: () => void }[];
  icon?: boolean;
  className?: string;
}

/** 누르면 달력이 열린다. 닫힌 채로도 화살표 키로 하루(좌우), 한 주(위아래)씩 옮긴다. */
export function DatePicker({ value, onChange, label, id, placeholder = "정하지 않음", min, presets, icon, className }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          aria-label={`${label}: ${value ? formatDay(value, true) : placeholder}`}
          onKeyDown={(e) => {
            if (open || !value || !(e.key in ARROWS)) return;
            e.preventDefault();
            const day = addDays(value, ARROWS[e.key]);
            if (!min || day >= min) onChange(day);
          }}
          className={cn(
            "flex h-8 min-w-0 items-center gap-2 rounded-md border border-input px-2 text-left text-sm whitespace-nowrap tabular-nums outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
            !value && "text-muted-foreground",
            className,
          )}
        >
          {icon && <CalendarDays className="size-4 shrink-0 text-muted-foreground" />}
          <span className="truncate">{value ? formatDay(value, value.slice(0, 4) !== today().slice(0, 4)) : placeholder}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2">
        <MonthGrid
          value={value}
          min={min}
          roomy
          className="touch:w-72"
          onSelect={(day) => {
            onChange(day);
            setOpen(false);
          }}
        />
        {presets && (
          <div className="mt-2 flex max-w-56 flex-wrap gap-1 border-t pt-2 touch:max-w-72">
            {presets.map((p) => (
              <Button
                key={p.label}
                type="button"
                variant="secondary"
                size="xs"
                className="flex-1 touch:h-9"
                onClick={() => {
                  p.pick();
                  setOpen(false);
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** 날짜 칸과 하루 전후, 어제, 오늘 단추. 날짜를 자주 바꿔 적는 곳에 쓴다. */
export function DateStepper({ value, onChange, label, id, className }: { value: Day; onChange: (day: Day) => void; label: string; id?: string; className?: string }) {
  const now = today();
  const quick = [
    { label: "-1일", name: "하루 전으로", day: addDays(value, -1) },
    { label: "어제", name: "어제", day: addDays(now, -1) },
    { label: "오늘", name: "오늘", day: now },
    { label: "+1일", name: "하루 뒤로", day: addDays(value, 1) },
  ];
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <DatePicker id={id} value={value} onChange={onChange} label={label} icon className="h-9 min-w-44 flex-1 touch:h-10" />
      <div className="flex flex-1 gap-1">
        {quick.map((q) => {
          const on = q.label === q.name && q.day === value;
          return (
            <button
              key={q.label}
              type="button"
              aria-label={q.name}
              aria-pressed={q.label === q.name ? on : undefined}
              onClick={() => onChange(q.day)}
              className={cn(
                "h-9 min-w-13 flex-1 rounded-md border px-2 text-sm whitespace-nowrap tabular-nums outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring touch:h-10",
                on ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground",
              )}
            >
              {q.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
