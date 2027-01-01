import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Slide } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { holidayName } from "@/lib/holidays";
import { addMonths, dayRange, formatDay, parts, startOfMonth, startOfWeek, today, WEEKDAYS, weekday, type Day } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** 작은 월 달력. 사이드 패널과 날짜 고르기에 함께 쓴다. */
export function MonthGrid(props: {
  value?: Day | null;
  /** 옅게 칠할 구간 */
  range?: [Day, Day];
  /** 이보다 앞선 날은 고를 수 없다 */
  min?: Day;
  /** 손가락으로 쓰는 기기에서 날짜를 크게 */
  roomy?: boolean;
  onSelect: (day: Day) => void;
  className?: string;
}) {
  const { value, range, min, roomy, onSelect } = props;
  const [shown, setShown] = useState({ value, month: startOfMonth(value ?? today()) });
  // 밖에서 날짜가 바뀌면 그 달을 보여 준다.
  if (shown.value !== value) setShown({ value, month: value ? startOfMonth(value) : shown.month });
  const { y, m } = parts(shown.month);
  const now = today();
  const go = (n: number) => setShown({ value, month: addMonths(shown.month, n) });

  return (
    <div className={cn("w-56 select-none", props.className)}>
      <div className="mb-1 flex items-center">
        <span className="flex-1 pl-2 text-sm font-medium tabular-nums">
          {y}년 {m}월
        </span>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="이전 달" onClick={() => go(-1)}>
          <ChevronLeft />
        </Button>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="다음 달" onClick={() => go(1)}>
          <ChevronRight />
        </Button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs">
        {WEEKDAYS.map((d) => (
          <span key={d} className="py-1 text-muted-foreground">
            {d}
          </span>
        ))}
      </div>
      <Slide value={shown.month} className="grid animate-none grid-cols-7 text-center text-xs">
        {dayRange(startOfWeek(shown.month), 42).map((day) => (
          <button
            key={day}
            type="button"
            aria-label={formatDay(day, true)}
            aria-pressed={day === value}
            disabled={min !== undefined && day < min}
            onClick={() => onSelect(day)}
            className={cn(
              "mx-auto flex size-7 items-center justify-center rounded-full tabular-nums transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-25",
              roomy && "touch:size-9",
              (weekday(day) === 0 || holidayName(day)) && "text-destructive",
              day.slice(0, 7) !== shown.month.slice(0, 7) && "opacity-35",
              range && day >= range[0] && day <= range[1] && "bg-accent",
              day === now && "font-semibold ring-1 ring-foreground/40 ring-inset",
              day === value && "bg-primary text-primary-foreground hover:bg-primary",
            )}
          >
            {parts(day).d}
          </button>
        ))}
      </Slide>
    </div>
  );
}
