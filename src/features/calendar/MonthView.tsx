import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { moveTo, type Occurrence } from "@/data/events";
import { addDays, dayRange, diffDays, formatDay, parts, startOfMonth, startOfWeek, today, WEEKDAYS, weekday, type Day } from "@/lib/dates";
import { elementAt, startDrag } from "@/lib/drag";
import { toLunar } from "@/lib/lunar";
import { cn } from "@/lib/utils";
import { EventChip } from "./EventChip";
import { holidayName } from "@/lib/holidays";
import { layoutBars } from "./layout";
import type { ViewProps } from "./views";

const LANE = 22;
const TOP = 28;
/** 가로로 든 폰처럼 낮은 화면에서도 하루에 일정 한 줄은 보이게 하고, 넘치면 달력을 굴린다. */
const MIN_ROW = TOP + LANE + 2;
/** 하루 칸이 이보다 좁으면 일정에 제목만 쓴다. */
const COMPACT = 116;
/** 이보다 좁으면 빈 곳을 눌러 그날을 연다. 손가락으로 칸을 정확히 누르기 어려워 새 일정은 길게 눌러 만든다. */
const TINY = 72;

export const monthRange = (cursor: Day): [Day, Day] => {
  const first = startOfMonth(cursor);
  const from = startOfWeek(first);
  const { y, m } = parts(first);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return [from, addDays(startOfWeek(last), 6)];
};

export function MonthView({ cursor, showLunar, ...view }: ViewProps & { cursor: Day; showLunar: boolean }) {
  const [from, to] = monthRange(cursor);
  const weeks = dayRange(from, (diffDays(from, to) + 1) / 7).map((_, i) => addDays(from, i * 7));
  const body = useRef<HTMLDivElement>(null);
  const [{ rowHeight, dayWidth }, setSize] = useState({ rowHeight: 110, dayWidth: 140 });
  const [moving, setMoving] = useState<{ key: string; days: number }>();
  const [range, setRange] = useState<[Day, Day]>();
  const [more, setMore] = useState<Day>();

  useEffect(() => {
    const el = body.current!;
    const observer = new ResizeObserver(() => setSize({ rowHeight: Math.max(MIN_ROW, el.clientHeight / weeks.length), dayWidth: el.clientWidth / 7 }));
    observer.observe(el);
    return () => observer.disconnect();
  }, [weeks.length]);

  const dayAt = (e: PointerEvent) => elementAt(e, "[data-day]")?.dataset.day;
  const list = moving
    ? view.occurrences.map((o) =>
        o.key === moving.key ? { ...o, firstDay: addDays(o.firstDay, moving.days), lastDay: addDays(o.lastDay, moving.days) } : o,
      )
    : view.occurrences;
  // 칸 아래쪽 한 줄은 "+n개"에 남긴다.
  const gap = dayWidth < COMPACT ? 2 : 4;
  const lanes = Math.max(1, Math.floor((rowHeight - TOP - 2) / LANE));

  function dragEvent(e: ReactPointerEvent, o: Occurrence) {
    e.stopPropagation();
    const origin = elementAt(e, "[data-day]")?.dataset.day;
    if (!origin) return;
    let days = 0;
    startDrag(e, {
      onMove(ev) {
        const day = dayAt(ev);
        if (day) days = diffDays(origin, day);
        setMoving({ key: o.key, days });
      },
      onDrop() {
        setMoving(undefined);
        if (days) view.onMove(o, moveTo(o.time, addDays(o.time.allDay ? o.time.startDate : o.date, days)));
      },
      onCancel: () => setMoving(undefined),
    });
  }

  function dragCreate(e: ReactPointerEvent, day: Day) {
    const cell = e.currentTarget as HTMLElement;
    let picked: [Day, Day] = [day, day];
    const create = () => {
      setRange(undefined);
      view.onCreate({ allDay: true, startDate: picked[0], endDate: picked[1] }, cell.getBoundingClientRect());
    };
    startDrag(e, {
      onMove(ev) {
        const other = dayAt(ev);
        if (other) setRange((picked = other < day ? [other, day] : [day, other]));
      },
      onDrop: create,
      onClick: dayWidth < TINY ? () => view.onPickDay(day) : create,
      onCancel: () => setRange(undefined),
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 grid-cols-7 border-b text-xs text-muted-foreground">
        {WEEKDAYS.map((d, i) => (
          <span key={d} className={cn("px-2 py-1.5", i === 0 && "text-destructive")}>
            {d}
          </span>
        ))}
      </div>
      <div ref={body} className="grid min-h-0 flex-1 overflow-y-auto" style={{ gridAutoRows: `minmax(${MIN_ROW}px, 1fr)` }}>
        {weeks.map((week) => {
          const bars = layoutBars(list, week, 7);
          // 넘치는 날에 걸친 막대는 마지막 층을 "+n개"에 내준다.
          const hiddenBars = new Set(
            bars.filter((b) => {
              const crowded = bars.some((x) => x.lane >= lanes && x.start < b.start + b.span && x.start + x.span > b.start);
              return b.lane >= (crowded ? lanes - 1 : lanes);
            }),
          );
          return (
            <div key={week} className="relative grid grid-cols-7 overflow-hidden border-b last:border-b-0">
              {dayRange(week, 7).map((day, column) => {
                const { m, d } = parts(day);
                const holiday = holidayName(day);
                const lunar = showLunar ? toLunar(day) : undefined;
                const total = bars.filter((b) => b.start <= column && b.start + b.span > column);
                const hidden = total.filter((b) => hiddenBars.has(b)).length;
                return (
                  <div
                    key={day}
                    data-day={day}
                    onPointerDown={(e) => dragCreate(e, day)}
                    className={cn(
                      "relative min-w-0 border-r last:border-r-0",
                      day.slice(0, 7) !== cursor.slice(0, 7) && "bg-muted/40",
                      range && day >= range[0] && day <= range[1] && "bg-accent",
                    )}
                  >
                    <div className="flex h-7 items-center gap-1 px-1 text-xs">
                      <button
                        type="button"
                        aria-label={`${formatDay(day)} 하루 보기`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => view.onPickDay(day)}
                        className={cn(
                          "flex h-5.5 min-w-5.5 shrink-0 items-center justify-center rounded-full px-1 tabular-nums outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                          (weekday(day) === 0 || holiday) && "text-destructive",
                          day.slice(0, 7) !== cursor.slice(0, 7) && "opacity-50",
                          day === today() && "bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
                        )}
                      >
                        {d === 1 ? `${m}월 1일` : d}
                      </button>
                      {holiday && <span className="truncate text-destructive">{holiday}</span>}
                      {lunar && dayWidth >= TINY && (d % 5 === 0 || lunar.day === 1 || lunar.day === 15) && (
                        <span className="ml-auto shrink-0 pr-1 text-[0.6875rem] text-muted-foreground tabular-nums">
                          음 {lunar.leap ? "윤" : ""}
                          {lunar.month}.{lunar.day}
                        </span>
                      )}
                    </div>
                    {hidden > 0 && (
                      <Popover open={more === day} onOpenChange={(open) => setMore(open ? day : undefined)}>
                        <PopoverAnchor asChild>
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => setMore(day)}
                            style={{ top: TOP + (lanes - 1) * LANE }}
                            className="absolute inset-x-1 z-10 h-5 rounded-sm px-1.5 text-left text-xs text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            +{hidden}개
                          </button>
                        </PopoverAnchor>
                        <PopoverContent className="w-60 p-3" onPointerDown={(e) => e.stopPropagation()}>
                          <p className="mb-2 text-sm font-medium">{formatDay(day)}</p>
                          <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
                            {total.map(({ occurrence: o }) => (
                              <EventChip
                                key={o.key}
                                occurrence={o}
                                color={view.colorOf(o.event.calendarId)}
                                style={{ height: 26 }}
                                onOpen={() => {
                                  const cell = body.current?.querySelector(`[data-day="${day}"]`);
                                  setMore(undefined);
                                  if (cell) view.onOpen(o, cell);
                                }}
                              />
                            ))}
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
                );
              })}
              {bars.map((b) => {
                if (hiddenBars.has(b)) return null;
                return (
                  <EventChip
                    key={b.occurrence.key}
                    occurrence={b.occurrence}
                    color={view.colorOf(b.occurrence.event.calendarId)}
                    before={b.before}
                    after={b.after}
                    faded={moving?.key === b.occurrence.key}
                    selected={view.selectedKey === b.occurrence.key}
                    compact={dayWidth < COMPACT}
                    onPointerDown={(e) => dragEvent(e, b.occurrence)}
                    onOpen={(el) => view.onOpen(b.occurrence, el)}
                    style={{
                      position: "absolute",
                      top: TOP + b.lane * LANE,
                      left: `calc(${(b.start / 7) * 100}% + ${b.before ? 0 : gap}px)`,
                      width: `calc(${(b.span / 7) * 100}% - ${(b.before ? 0 : gap) + (b.after ? 0 : gap + 1)}px)`,
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
