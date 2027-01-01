import { MapPin } from "lucide-react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useMemo, useRef } from "react";
import type { Occurrence } from "@/data/events";
import { diffDays, formatDay, formatMinutes, today, toWall, type Day } from "@/lib/dates";
import { tagSolid } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { holidayName } from "@/lib/holidays";
import type { ViewProps } from "./views";

type Row = { type: "day"; day: Day } | { type: "event"; day: Day; occurrence: Occurrence };

export const timeLabel = ({ time }: Occurrence) =>
  time.allDay
    ? "종일"
    : `${formatMinutes(toWall(time.startAt).minutes)} – ${formatMinutes(toWall(time.endAt).minutes)}`;

export function AgendaView(props: Pick<ViewProps, "occurrences" | "colorOf" | "onOpen" | "selectedKey"> & { from: Day; empty: string }) {
  const { occurrences, from } = props;
  const rows = useMemo(() => {
    const result: Row[] = [];
    let last = "";
    for (const occurrence of occurrences) {
      const day = occurrence.firstDay < from ? from : occurrence.firstDay;
      if (day !== last) result.push({ type: "day", day });
      last = day;
      result.push({ type: "event", day, occurrence });
    }
    return result;
  }, [occurrences, from]);
  const scroller = useRef<HTMLDivElement>(null);
  const list = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) => (rows[i].type === "day" ? 44 : 40),
    overscan: 10,
  });
  if (!rows.length) return <p className="p-6 text-sm text-muted-foreground">{props.empty}</p>;

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
      <div className="relative mx-auto max-w-3xl" style={{ height: list.getTotalSize() + 24 }}>
        {list.getVirtualItems().map((v) => {
          const row = rows[v.index];
          const position = { height: v.size, transform: `translateY(${v.start}px)` };
          if (row.type === "day") {
            const away = diffDays(today(), row.day);
            const holiday = holidayName(row.day);
            return (
              <div key={v.key} style={position} className="absolute inset-x-0 top-0 flex items-end gap-2 px-6 @max-md/main:px-5 pb-1.5 text-sm">
                <span className={cn("font-semibold", holiday && "text-destructive")}>{formatDay(row.day, row.day.slice(0, 4) !== today().slice(0, 4))}</span>
                {holiday && <span className="text-xs leading-5 text-destructive">{holiday}</span>}
                <span className="text-xs leading-5 text-muted-foreground tabular-nums">
                  {away === 0 ? "오늘" : away === 1 ? "내일" : away > 0 ? `${away}일 뒤` : `${-away}일 전`}
                </span>
              </div>
            );
          }
          const o = row.occurrence;
          return (
            <button
              key={v.key}
              type="button"
              style={position}
              data-event={o.key}
              onClick={(e) => props.onOpen(o, e.currentTarget)}
              className={cn(
                "absolute inset-x-4 @max-md/main:inset-x-3 top-0 flex items-center gap-3 rounded-md px-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                props.selectedKey === o.key && "bg-accent",
              )}
            >
              <span className="h-6 w-1 shrink-0 rounded-full" style={{ backgroundColor: tagSolid(props.colorOf(o.event.calendarId)) }} />
              <span className="w-40 shrink-0 text-muted-foreground tabular-nums @max-md/main:w-17">
                {timeLabel(o).split(" – ")[0]}
                {!o.time.allDay && <span className="@max-md/main:hidden"> – {timeLabel(o).split(" – ")[1]}</span>}
              </span>
              <span className="truncate font-medium">{o.event.title || "제목 없음"}</span>
              {o.lastDay > o.firstDay && (
                <span className="shrink-0 text-xs text-muted-foreground">{formatDay(o.lastDay)}까지</span>
              )}
              {o.event.location && (
                <span className="ml-auto flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="size-3 shrink-0" />
                  <span className="truncate">{o.event.location}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
