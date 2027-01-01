import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { moveTo, type EventTime, type Occurrence, type TimedTime } from "@/data/events";
import { addDays, dayRange, diffDays, formatDay, formatMinutes, fromWall, localTz, parts, today, toWall, WEEKDAYS, weekday, type Day } from "@/lib/dates";
import { edgeScroll, elementAt, startDrag } from "@/lib/drag";
import { tagSolid, tagStyle } from "@/lib/tagColors";
import { useNarrow } from "@/lib/screen";
import { cn } from "@/lib/utils";
import { EventChip } from "./EventChip";
import { holidayName } from "@/lib/holidays";
import { layoutBars, layoutBlocks } from "./layout";
import type { ViewProps } from "./views";

const HOUR = 48;
const SNAP = 15;
const LANE = 22;
const DAY_MIN = 1440;

/** 하루를 넘는 시간 일정은 위쪽 종일 칸에 둔다. */
const inAllDayLane = (o: Occurrence) => o.time.allDay || o.time.endAt - o.time.startAt >= 86_400_000;

/** 주 보기와 일 보기 */
export function TimeGrid({ from, days, ...view }: ViewProps & { from: Day; days: number }) {
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState<{ key: string; time: EventTime }>();
  const [picked, setPicked] = useState<{ day: Day; start: number; end: number }>();
  const now = useNow();
  const columns = dayRange(from, days);
  const compact = useNarrow(grid, 576) && days > 1;
  const template = `var(--gutter) repeat(${days}, minmax(0, 1fr))`;

  useEffect(() => {
    scroller.current!.scrollTop = 6.75 * HOUR;
  }, []);

  const list = view.occurrences.map((o) => (moving?.key === o.key ? preview(o, moving.time) : o));
  const bars = layoutBars(list.filter(inAllDayLane), from, days);
  const timed = list.filter((o) => !inAllDayLane(o));

  /** 포인터가 가리키는 날짜와 분 */
  const pointAt = (e: { clientX: number; clientY: number }) => {
    const r = grid.current!.getBoundingClientRect();
    const column = Math.min(days - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * days)));
    const minutes = Math.min(DAY_MIN, Math.max(0, ((e.clientY - r.top) / HOUR) * 60));
    return { day: columns[column], minutes };
  };
  const snap = (minutes: number) => Math.round(minutes / SNAP) * SNAP;

  function dragBlock(e: ReactPointerEvent, o: Occurrence, resize: boolean) {
    e.stopPropagation();
    const time = o.time as TimedTime;
    const start = toWall(time.startAt);
    const grab = pointAt(e);
    let next = time;
    startDrag(e, {
      onMove(ev) {
        edgeScroll(scroller.current, ev);
        const p = pointAt(ev);
        const delta = diffDays(grab.day, p.day) * DAY_MIN + snap(p.minutes - grab.minutes);
        if (resize) {
          next = { ...time, endAt: Math.max(time.startAt + SNAP * 60_000, time.endAt + delta * 60_000) };
        } else {
          const total = start.minutes + delta;
          const startAt = fromWall(addDays(start.day, Math.floor(total / DAY_MIN)), ((total % DAY_MIN) + DAY_MIN) % DAY_MIN);
          next = { ...time, startAt, endAt: startAt + time.endAt - time.startAt };
        }
        setMoving({ key: o.key, time: next });
      },
      onDrop() {
        setMoving(undefined);
        if (next.startAt !== time.startAt || next.endAt !== time.endAt) view.onMove(o, next);
      },
      onCancel: () => setMoving(undefined),
    });
  }

  function dragBar(e: ReactPointerEvent, o: Occurrence) {
    e.stopPropagation();
    const origin = elementAt(e, "[data-day]")?.dataset.day;
    if (!origin) return;
    let next = o.time;
    startDrag(e, {
      onMove(ev) {
        const day = elementAt(ev, "[data-day]")?.dataset.day;
        if (day) next = moveTo(o.time, addDays(o.time.allDay ? o.time.startDate : o.date, diffDays(origin, day)));
        setMoving({ key: o.key, time: next });
      },
      onDrop() {
        setMoving(undefined);
        if (next !== o.time) view.onMove(o, next);
      },
      onCancel: () => setMoving(undefined),
    });
  }

  function dragCreate(e: ReactPointerEvent) {
    const origin = pointAt(e);
    const base = Math.floor(origin.minutes / 30) * 30;
    let sel = { day: origin.day, start: base, end: Math.min(DAY_MIN, base + 60) };
    const column = grid.current!.children[columns.indexOf(origin.day)].getBoundingClientRect();
    const create = () => {
      setPicked(undefined);
      view.onCreate(
        { allDay: false, startAt: fromWall(sel.day, sel.start), endAt: fromWall(sel.day, sel.end), tz: localTz() },
        new DOMRect(column.left, column.top + (sel.start / 60) * HOUR, column.width, ((sel.end - sel.start) / 60) * HOUR),
      );
    };
    startDrag(e, {
      onMove(ev) {
        edgeScroll(scroller.current, ev);
        const at = snap(pointAt(ev).minutes);
        sel = at > base ? { ...sel, start: base, end: Math.max(at, base + SNAP) } : { ...sel, start: at, end: base + 30 };
        setPicked(sel);
      },
      onDrop: create,
      onClick: create,
      onCancel: () => setPicked(undefined),
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col [--gutter:3.5rem] @max-xl/main:[--gutter:3rem]">
      <div className="shrink-0 border-b pr-[var(--scrollbar,0px)]">
        <div className="grid" style={{ gridTemplateColumns: template }}>
          <span />
          {columns.map((day) => {
            const holiday = holidayName(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => view.onPickDay(day)}
                aria-label={`${formatDay(day)} 하루 보기`}
                className={cn("flex min-w-0 items-center gap-1.5 border-l px-2 py-1.5 text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset", days > 1 && "@max-xl/main:flex-col @max-xl/main:gap-0.5 @max-xl/main:px-0")}
              >
                <span className={cn("text-muted-foreground", (weekday(day) === 0 || holiday) && "text-destructive")}>
                  {WEEKDAYS[weekday(day)]}
                </span>
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-medium tabular-nums",
                    (weekday(day) === 0 || holiday) && "text-destructive",
                    day === now.day && "bg-primary text-primary-foreground",
                  )}
                >
                  {parts(day).d}
                </span>
                {holiday && <span className={cn("truncate text-destructive", days > 1 && "@max-xl/main:hidden")}>{holiday}</span>}
              </button>
            );
          })}
        </div>
        <div className="grid" style={{ gridTemplateColumns: template }}>
          <span className="py-1 pr-2 text-right text-[0.6875rem] @max-xl/main:pr-1.5 text-muted-foreground">종일</span>
          <div
            className="relative col-start-2 -col-end-1 grid max-h-40 overflow-y-auto"
            style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))`, height: Math.max(1, ...bars.map((b) => b.lane + 1)) * LANE + 6 }}
          >
            {columns.map((day) => (
              <div
                key={day}
                data-day={day}
                className="border-l"
                onClick={(e) =>
                  view.onCreate({ allDay: true, startDate: day, endDate: day }, e.currentTarget.getBoundingClientRect())
                }
              />
            ))}
            {bars.map((b) => (
              <EventChip
                key={b.occurrence.key}
                occurrence={b.occurrence}
                color={view.colorOf(b.occurrence.event.calendarId)}
                before={b.before}
                after={b.after}
                faded={moving?.key === b.occurrence.key}
                selected={view.selectedKey === b.occurrence.key}
                compact={compact}
                onPointerDown={(e) => dragBar(e, b.occurrence)}
                onOpen={(el) => view.onOpen(b.occurrence, el)}
                style={{
                  position: "absolute",
                  top: 2 + b.lane * LANE,
                  left: `calc(${(b.start / days) * 100}% + 3px)`,
                  width: `calc(${(b.span / days) * 100}% - 6px)`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none]">
        <div className="relative grid" style={{ gridTemplateColumns: template, height: 24 * HOUR }}>
          <div className="relative text-right text-[0.6875rem] text-muted-foreground tabular-nums">
            {Array.from({ length: 23 }, (_, i) => (
              <span key={i} className="absolute right-2 whitespace-nowrap @max-xl/main:right-1 @max-xl/main:text-[0.625rem] -translate-y-1/2" style={{ top: (i + 1) * HOUR }}>
                {`${i + 1 < 12 ? "오전" : "오후"} ${(i + 1) % 12 || 12}시`}
              </span>
            ))}
          </div>
          <div
            ref={grid}
            onPointerDown={dragCreate}
            className="relative col-start-2 -col-end-1 grid"
            style={{
              gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))`,
              backgroundImage: "linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
              backgroundSize: `100% ${HOUR}px`,
            }}
          >
            {columns.map((day) => (
              <div key={day} className="relative border-l">
                {layoutBlocks(timed.filter((o) => o.firstDay <= day && o.lastDay >= day).map((o) => slice(o, day))).map(
                  ({ item, column, columns: n }) => {
                    const o = item.occurrence;
                    const color = view.colorOf(o.event.calendarId);
                    const height = Math.max(((item.end - item.start) / 60) * HOUR - 2, 18);
                    return (
                      <button
                        key={o.key}
                        type="button"
                        data-event={o.key}
                        onPointerDown={(e) => dragBlock(e, o, false)}
                        onClick={(e) => view.onOpen(o, e.currentTarget)}
                        style={{
                          ...tagStyle(color),
                          borderLeft: `3px solid ${tagSolid(color)}`,
                          top: (item.start / 60) * HOUR + 1,
                          height,
                          left: `calc(${(column / n) * 100}% + 2px)`,
                          width: `calc(${100 / n}% - 6px)`,
                        }}
                        className={cn(
                          "absolute z-10 overflow-hidden rounded-md text-left text-xs leading-tight outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          compact ? "px-0.5 text-[0.6875rem]" : "px-1.5",
                          height > 30 && "flex flex-col gap-0.5 py-1",
                          moving?.key === o.key && "z-20 opacity-75 shadow-lg",
                          view.selectedKey === o.key && "ring-2 ring-ring",
                        )}
                      >
                        <span className={cn("block font-medium", compact ? "overflow-hidden break-all" : "truncate")}>{o.event.title || "제목 없음"}</span>
                        {height > 30 && !compact && (
                          <span className="block truncate tabular-nums opacity-80">
                            {formatMinutes(toWall((o.time as TimedTime).startAt).minutes)} –{" "}
                            {formatMinutes(toWall((o.time as TimedTime).endAt).minutes)}
                          </span>
                        )}
                        {height > 60 && !compact && o.event.location && <span className="block truncate opacity-80">{o.event.location}</span>}
                        {o.lastDay === day && (
                          <span
                            className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize"
                            onPointerDown={(e) => dragBlock(e, o, true)}
                          />
                        )}
                      </button>
                    );
                  },
                )}
                {picked?.day === day && (
                  <div
                    className="pointer-events-none absolute inset-x-0.5 z-20 rounded-md bg-foreground/15 px-1.5 py-1 text-xs tabular-nums"
                    style={{ top: (picked.start / 60) * HOUR, height: ((picked.end - picked.start) / 60) * HOUR }}
                  >
                    {formatMinutes(picked.start)} – {formatMinutes(picked.end)}
                  </div>
                )}
                {now.day === day && (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-20 h-px bg-destructive"
                    style={{ top: (now.minutes / 60) * HOUR }}
                  >
                    <span className="absolute -top-[3px] -left-1 size-[7px] rounded-full bg-destructive" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 그날에 해당하는 부분만 분 단위로 자른다. */
function slice(occurrence: Occurrence, day: Day) {
  const time = occurrence.time as TimedTime;
  const start = toWall(time.startAt);
  const end = toWall(time.endAt);
  return {
    occurrence,
    start: start.day < day ? 0 : start.minutes,
    end: Math.max(end.day > day ? DAY_MIN : end.minutes, (start.day < day ? 0 : start.minutes) + 20),
  };
}

function preview(o: Occurrence, time: EventTime): Occurrence {
  return time.allDay
    ? { ...o, time, firstDay: time.startDate, lastDay: time.endDate }
    : { ...o, time, firstDay: toWall(time.startAt).day, lastDay: toWall(time.endAt - 1).day };
}

function useNow() {
  const [now, setNow] = useState(() => toWall(Date.now()));
  useEffect(() => {
    const id = setInterval(() => setNow(toWall(Date.now())), 30_000);
    return () => clearInterval(id);
  }, []);
  return { ...now, day: today() };
}
