import { Repeat } from "lucide-react";
import type { CSSProperties, PointerEvent } from "react";
import type { Occurrence } from "@/data/events";
import { formatMinutes, toWall } from "@/lib/dates";
import { tagSolid, tagStyle, type TagColor } from "@/lib/tagColors";
import { cn } from "@/lib/utils";

/** 종일이거나 여러 날에 걸친 일정은 막대로, 나머지는 점과 시각으로 그린다. */
export const isBar = (o: Occurrence) => o.time.allDay || o.firstDay !== o.lastDay;

export function EventChip(props: {
  occurrence: Occurrence;
  color: TagColor;
  before?: boolean;
  after?: boolean;
  faded?: boolean;
  selected?: boolean;
  style?: CSSProperties;
  onPointerDown?: (e: PointerEvent<HTMLButtonElement>) => void;
  onOpen: (el: HTMLElement) => void;
}) {
  const { occurrence: o, color, before, after } = props;
  const bar = isBar(o);
  const start = o.time.allDay || before ? "" : formatMinutes(toWall(o.time.startAt).minutes);
  return (
    <button
      type="button"
      data-event={o.key}
      title={`${start ? `${start} ` : ""}${o.event.title || "제목 없음"}`}
      onPointerDown={props.onPointerDown}
      onClick={(e) => {
        e.stopPropagation();
        props.onOpen(e.currentTarget);
      }}
      style={{ ...(bar ? tagStyle(color) : {}), ...props.style }}
      className={cn(
        "flex h-5 min-w-0 transition-[filter,background-color,opacity] items-center gap-1 rounded-sm px-1.5 text-left text-xs outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring dark:hover:brightness-125",
        !bar && "hover:bg-accent",
        before && "rounded-l-none",
        after && "rounded-r-none",
        props.faded ? "opacity-40" : "animate-fade",
        props.selected && "ring-2 ring-ring",
      )}
    >
      {!bar && <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: tagSolid(color) }} />}
      {start && <span className={cn("shrink-0 tabular-nums", !bar && "text-muted-foreground")}>{start}</span>}
      <span className="truncate font-medium">{o.event.title || "제목 없음"}</span>
      {o.event.recurrence && <Repeat aria-label="반복" className="ml-auto size-2.5 shrink-0 opacity-50" />}
    </button>
  );
}
