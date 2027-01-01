import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ProjectGroup, ProjectItem } from "@/data/projects";
import { addDays, addMonths, dayRange, diffDays, formatDay, parts, startOfMonth, startOfWeek, today, weekday, type Day } from "@/lib/dates";
import { startDrag } from "@/lib/drag";
import { TOUCH, useNarrow } from "@/lib/screen";
import { tagSolid, tagStyle } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { holidayName } from "@/lib/holidays";
import { formatRange, isOverdue } from "./model";
import type { ProjectViewProps } from "./view";

const SCALES = { day: ["일", 36], week: ["주", 14], month: ["월", 5] } as const;
type Scale = keyof typeof SCALES;
const ROW = 36;
const HEAD = 48;

type Span = { startDate: Day | null; dueDate: Day | null };
type Row = { type: "group"; key: string; group: ProjectGroup } | { type: "item"; key: string; item: ProjectItem; sub: boolean };

/** 작업 기간을 막대로 그리고 끌어서 옮기거나 늘린다. */
export function TimelineView(props: ProjectViewProps) {
  const { data, index, actions } = props;
  const [scale, setScale] = useState<Scale>(() => (localStorage.getItem("timeline-scale") as Scale | null) ?? "day");
  const width = SCALES[scale][1];
  const [moving, setMoving] = useState<{ id: string } & Span>();
  const scroller = useRef<HTMLDivElement>(null);
  const NAME = useNarrow(scroller, 560) ? 132 : 260;
  const now = today();

  const rows = useMemo(
    () =>
      data.groups.flatMap((group): Row[] => {
        const items = index.roots.filter((i) => i.groupId === group.id);
        if (!items.length) return [];
        return [
          { type: "group", key: group.id, group },
          ...items.flatMap((item): Row[] => [
            { type: "item", key: item.id, item, sub: false },
            // 기간이 있는 하위 작업만 함께 보여 준다.
            ...index.children(item.id).filter((c) => c.startDate || c.dueDate).map((c): Row => ({ type: "item", key: c.id, item: c, sub: true })),
          ]),
        ];
      }),
    [data.groups, index],
  );

  // 앞뒤로 여유를 두되, 끌어 옮기는 동안에는 범위가 바뀌지 않는다.
  const [from, days] = useMemo(() => {
    const used = data.items.flatMap((i) => [i.startDate, i.dueDate]).filter((d) => d !== null).concat(now).sort();
    const first = startOfWeek(addDays(startOfMonth(used[0]), -7));
    const pad = { day: 60, week: 150, month: 400 }[scale];
    return [first, diffDays(first, addDays(used.at(-1)!, pad))];
  }, [data.items, now, scale]);

  const x = (day: Day) => diffDays(from, day) * width;
  const toToday = (behavior: ScrollBehavior) => {
    const el = scroller.current!;
    el.scrollTo({ left: x(now) - (el.clientWidth - NAME) / 4, behavior });
  };
  useEffect(() => {
    localStorage.setItem("timeline-scale", scale);
    toToday("instant");
  }, [scale]);

  const list = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW,
    getItemKey: (i) => rows[i].key,
    overscan: 10,
    scrollMargin: HEAD,
  });

  const months: Day[] = [];
  for (let m = startOfMonth(from); m < addDays(from, days); m = addMonths(m, 1)) months.push(m);
  const ticks = scale === "day" ? dayRange(from, days) : scale === "week" ? dayRange(from, Math.ceil(days / 7)).map((_, i) => addDays(from, i * 7)) : [];

  const drag = (e: ReactPointerEvent, item: ProjectItem, mode: "move" | "start" | "end") => {
    e.stopPropagation();
    const due = (item.dueDate ?? item.startDate)!;
    const begin = item.startDate ?? due;
    const originX = e.clientX + scroller.current!.scrollLeft;
    let next: Span = { startDate: item.startDate, dueDate: item.dueDate };
    startDrag(e, {
      onMove(ev) {
        const delta = Math.round((ev.clientX + scroller.current!.scrollLeft - originX) / width);
        if (mode === "move") next = { startDate: item.startDate && addDays(begin, delta), dueDate: item.dueDate && addDays(due, delta) };
        else if (mode === "start") {
          const s = addDays(begin, delta);
          next = { startDate: s > due ? due : s, dueDate: due };
        } else {
          const d = addDays(due, delta);
          next = { startDate: begin, dueDate: d < begin ? begin : d };
        }
        setMoving({ id: item.id, ...next });
      },
      onDrop() {
        setMoving(undefined);
        if (next.startDate !== item.startDate || next.dueDate !== item.dueDate) actions.patch("item", item.id, next);
      },
      onCancel: () => setMoving(undefined),
      onClick: () => props.onOpen(item.id),
    });
  };
  const place = (e: React.MouseEvent, item: ProjectItem) => {
    const left = e.currentTarget.getBoundingClientRect().left;
    const day = addDays(from, Math.floor((e.clientX - left) / width));
    actions.patch("item", item.id, { startDate: day, dueDate: addDays(day, scale === "day" ? 2 : 6) });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 px-4 pb-2">
        <Tabs value={scale} onValueChange={(v) => setScale(v as Scale)}>
          <TabsList>
            {(Object.keys(SCALES) as Scale[]).map((s) => (
              <TabsTrigger key={s} value={s}>
                {SCALES[s][0]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button variant="outline" size="sm" onClick={() => toToday("smooth")}>
          오늘
        </Button>
        <span className="text-xs text-muted-foreground @max-md/main:hidden">
          {rows.length ? `막대를 ${TOUCH ? "길게 눌러 " : ""}끌어 옮기고, 양 끝을 끌어 기간을 바꿉니다. 빈 줄을 누르면 기간이 생깁니다.` : "보여 줄 작업이 없습니다."}
        </span>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto border-t">
        <div className="relative" style={{ width: NAME + days * width, height: HEAD + list.getTotalSize() + 40, minHeight: "100%" }}>
          {/* 주말과 공휴일, 오늘 */}
          <div aria-hidden className="pointer-events-none absolute bottom-0" style={{ left: NAME, top: HEAD, width: days * width }}>
            {scale === "day" &&
              ticks.map((d) => (weekday(d) === 0 || weekday(d) === 6 || holidayName(d)) && <span key={d} className="absolute inset-y-0 bg-muted/60" style={{ left: x(d), width }} />)}
            {months.map((m) => m >= from && <span key={m} className="absolute inset-y-0 w-px bg-border" style={{ left: x(m) }} />)}
            <span className="absolute inset-y-0 w-px bg-primary" style={{ left: x(now) + width / 2 }} />
          </div>

          <div aria-hidden className="pointer-events-none absolute inset-0">
            <span className="sticky left-0 block h-full border-r bg-background" style={{ width: NAME }} />
          </div>

          <div className="sticky top-0 z-30 flex border-b bg-background" style={{ height: HEAD }}>
            <span className="sticky left-0 z-10 flex shrink-0 items-end border-r bg-background px-4 pb-1.5 text-xs text-muted-foreground" style={{ width: NAME }}>
              작업
            </span>
            <div className="relative text-xs tabular-nums">
              {months.map((m, i) => {
                const left = Math.max(0, x(m));
                const end = months[i + 1] ? x(months[i + 1]) : days * width;
                const { y, m: month } = parts(m);
                return (
                  <span key={m} className="absolute top-0 flex h-6 items-center" style={{ left, width: end - left }}>
                    <span className="sticky truncate px-1.5 font-medium" style={{ left: NAME }}>
                      {month === 1 || i === 0 ? `${y}년 ` : ""}
                      {month}월
                    </span>
                  </span>
                );
              })}
              {ticks.map((d) => (
                <span
                  key={d}
                  className={cn("absolute top-6 flex h-6 items-center text-muted-foreground", scale === "day" ? "justify-center" : "pl-1", scale === "day" && (weekday(d) === 0 || holidayName(d)) && "text-destructive")}
                  style={{ left: x(d), width: scale === "day" ? width : 7 * width }}
                >
                  <span className={cn(d === now && scale === "day" && "flex size-5 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground")}>{parts(d).d}</span>
                </span>
              ))}
            </div>
          </div>

          {list.getVirtualItems().map((v) => {
            const row = rows[v.index];
            const style = { height: v.size, transform: `translateY(${v.start}px)` };
            if (row.type === "group") {
              return (
                <div key={v.key} style={style} className="absolute inset-x-0 top-0 flex border-b">
                  <span className="sticky left-0 z-20 flex shrink-0 items-center gap-2 border-r bg-background px-4 @max-md/main:px-3 text-sm font-semibold" style={{ width: NAME, color: `var(--tag-${row.group.color}-fg)` }}>
                    <span className="size-2 rounded-full" style={{ backgroundColor: tagSolid(row.group.color) }} />
                    <span className="truncate">{row.group.name}</span>
                  </span>
                </div>
              );
            }
            const { item, sub } = row;
            const done = index.isDone(item);
            const span: Span = moving?.id === item.id ? moving : item;
            const due = span.dueDate ?? span.startDate;
            const begin = span.startDate ?? due;
            const status = index.statusOf(item);
            return (
              <div key={v.key} style={style} className="group/row absolute inset-x-0 top-0 flex border-b">
                <button
                  type="button"
                  onClick={() => props.onOpen(item.id)}
                  style={{ width: NAME }}
                  className={cn(
                    "sticky left-0 z-20 shrink-0 truncate border-r bg-background pr-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    NAME < 200 ? cn("pl-3", sub && "pl-6 text-muted-foreground") : sub ? "pl-12 text-muted-foreground" : "pl-8",
                    props.openId === item.id ? "bg-accent" : "group-hover/row:bg-accent",
                  )}
                >
                  {item.title || "제목 없음"}
                </button>
                <div className="relative flex-1" onClick={due ? undefined : (e) => place(e, item)}>
                  {due && begin && (
                    <div
                      data-bar={item.id}
                      onPointerDown={(e) => drag(e, item, "move")}
                      title={`${item.title}: ${formatRange(span.startDate, span.dueDate)}`}
                      style={{
                        ...tagStyle(status?.color ?? "gray"),
                        left: x(begin) + 1,
                        width: Math.max((diffDays(begin, due) + 1) * width - 2, 8),
                        borderLeft: `3px solid ${tagSolid(status?.color ?? "gray")}`,
                      }}
                      className={cn("absolute top-1.5 flex h-6 items-center rounded text-xs font-medium", moving?.id === item.id && "shadow-lg", isOverdue(item, done) && "ring-1 ring-destructive")}
                    >
                      <span className={cn("absolute px-2 whitespace-nowrap", (diffDays(begin, due) + 1) * width < 90 ? "left-full text-foreground" : "left-0 max-w-full truncate")}>
                        {moving?.id === item.id ? `${formatDay(begin)} – ${formatDay(due)}` : item.title}
                      </span>
                      <span className="absolute inset-y-0 -left-1 w-2 cursor-ew-resize" onPointerDown={(e) => drag(e, item, "start")} />
                      <span className="absolute inset-y-0 -right-1 w-2 cursor-ew-resize" onPointerDown={(e) => drag(e, item, "end")} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
