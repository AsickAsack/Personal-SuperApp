import { CalendarRange, Check, ExternalLink, Settings2, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MonthGrid } from "@/components/MonthGrid";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Priority, ProjectColumn, ProjectItem } from "@/data/projects";
import { formatShortDay, type Day } from "@/lib/dates";
import { openExternal } from "@/lib/openExternal";
import { tagSolid, tagStyle, type TagColor } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { formatRange, parseNumber, PRIORITIES, safeUrl } from "./model";

const cell =
  "flex h-full w-full min-w-0 items-center px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** Enter나 바깥 누르기로 저장하고 Esc로 되돌리는 글자 칸 */
export function TextCell(props: {
  value: string;
  onSave: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  inputMode?: "decimal";
  autoFocus?: boolean;
  /** 비우고 저장하면 원래 값으로 되돌린다. */
  required?: boolean;
  onEnter?: () => void;
}) {
  const { value } = props;
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(value);
  }
  const cancelled = useRef(false);
  const latest = useRef({ draft, value, required: props.required, save: props.onSave });
  useEffect(() => {
    latest.current = { draft, value, required: props.required, save: props.onSave };
  });
  const commit = () => {
    const { draft: d, value: v, required, save } = latest.current;
    const next = (required ? d.trim() : d).normalize("NFC");
    if (required && (!next || next === v)) setDraft(v);
    else if (!cancelled.current && next !== v) save(next);
    cancelled.current = false;
  };
  // 스크롤로 줄이 사라지거나 화면을 옮겨도 쓰던 내용을 잃지 않는다.
  useEffect(() => () => commit(), []);
  return (
    <input
      size={1}
      value={draft}
      autoFocus={props.autoFocus}
      aria-label={props.label}
      placeholder={props.placeholder}
      inputMode={props.inputMode}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Enter") {
          e.currentTarget.blur();
          props.onEnter?.();
        } else if (e.key === "Escape") {
          e.stopPropagation();
          cancelled.current = true;
          setDraft(value);
          e.currentTarget.blur();
        }
      }}
      className={cn(cell, "bg-transparent placeholder:text-muted-foreground/60", props.className)}
    />
  );
}

export interface PillOption<T> {
  value: T;
  label: string;
  color: TagColor;
}

/** 색 라벨 하나를 고르는 칸 */
export function PillCell<T extends string | number>(props: {
  value: T | null;
  options: PillOption<T>[];
  onChange: (value: T | null) => void;
  label: string;
  empty?: string;
  onEdit?: () => void;
  className?: string;
}) {
  const current = props.options.find((o) => o.value === props.value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`${props.label}: ${current?.label ?? "없음"}`} className={cn(cell, "group/pill p-1", props.className)}>
          <span
            style={current && tagStyle(current.color)}
            className={cn(
              "flex h-6 w-full min-w-0 items-center justify-center rounded px-2 text-xs font-medium",
              !current && "text-muted-foreground/60 group-hover/pill:bg-accent",
            )}
          >
            <span className="truncate">{current?.label || (props.empty ?? "")}</span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="min-w-40">
        {props.options.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => props.onChange(o.value)}>
            <span className="size-2.5 rounded-full" style={{ backgroundColor: tagSolid(o.color) }} />
            <span className="flex-1">{o.label || "이름 없음"}</span>
            {o.value === props.value && <Check />}
          </DropdownMenuItem>
        ))}
        {props.value !== null && (
          <DropdownMenuItem onSelect={() => props.onChange(null)}>
            <X className="size-2.5" /> 지우기
          </DropdownMenuItem>
        )}
        {props.onEdit && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={props.onEdit}>
              <Settings2 /> 라벨 편집
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const PRIORITY_OPTIONS: PillOption<Priority>[] = PRIORITIES;
export const PriorityCell = (props: { value: Priority; onChange: (value: Priority) => void; empty?: string; className?: string }) => (
  <PillCell<Priority>
    label="우선순위"
    value={props.value || null}
    options={PRIORITY_OPTIONS}
    onChange={(v) => props.onChange(v ?? 0)}
    empty={props.empty}
    className={props.className}
  />
);

/** 시작일과 마감일. 하루만 고르면 마감일이고, 더 이른 날을 고르면 시작일이 된다. */
export function RangeCell(props: {
  item: Pick<ProjectItem, "startDate" | "dueDate">;
  overdue: boolean;
  onChange: (value: { startDate: Day | null; dueDate: Day | null }) => void;
  empty?: ReactNode;
  className?: string;
}) {
  const { startDate, dueDate } = props.item;
  const [field, setField] = useState<"start" | "due">("due");
  const text = formatRange(startDate, dueDate);
  const pick = (day: Day) => {
    if (field === "start") props.onChange({ startDate: day, dueDate: dueDate && dueDate < day ? day : dueDate });
    else props.onChange({ startDate: startDate && startDate > day ? null : startDate, dueDate: day });
  };
  return (
    <Popover onOpenChange={(open) => open && setField("due")}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`기간: ${text || "없음"}${props.overdue ? ", 마감 지남" : ""}`}
          className={cn(cell, "group/range justify-center tabular-nums hover:bg-accent/60", props.overdue && "text-destructive", props.className)}
        >
          <span className="truncate">{text || (props.empty ?? <CalendarRange className="size-4 text-muted-foreground/60 opacity-0 group-hover/range:opacity-100 touch:opacity-100" />)}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-auto p-3">
        <div className="mb-2 grid grid-cols-2 gap-1.5">
          {([["start", "시작일", startDate], ["due", "마감일", dueDate]] as const).map(([id, label, value]) => (
            <button
              key={id}
              type="button"
              aria-pressed={field === id}
              onClick={() => setField(id)}
              className={cn(
                "flex h-11 flex-col justify-center rounded-md border px-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                field === id && "border-primary ring-1 ring-primary",
              )}
            >
              <span className="text-muted-foreground">{label}</span>
              <span className="tabular-nums">{value ? formatShortDay(value) : "없음"}</span>
            </button>
          ))}
        </div>
        <MonthGrid
          value={field === "start" ? startDate : dueDate}
          range={startDate && dueDate ? [startDate, dueDate] : undefined}
          onSelect={pick}
        />
        {(startDate || dueDate) && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 w-full text-muted-foreground"
            onClick={() => props.onChange(field === "start" ? { startDate: null, dueDate } : { startDate: null, dueDate: null })}
          >
            {field === "start" ? "시작일 지우기" : "날짜 지우기"}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

function DayCell(props: { value: string; label: string; onChange: (value: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const set = (value: string) => {
    props.onChange(value);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`${props.label}: ${props.value || "없음"}`} className={cn(cell, "justify-center tabular-nums hover:bg-accent/60", props.className)}>
          {props.value && formatShortDay(props.value)}
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-auto p-2">
        <MonthGrid value={props.value || null} onSelect={set} />
        {props.value && (
          <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => set("")}>
            지우기
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** 사용자가 추가한 열의 칸 */
export function CustomCell(props: { column: ProjectColumn; value: string; onChange: (value: string) => void; onEditOptions: () => void; className?: string }) {
  const { column, value, onChange, className } = props;
  const label = column.name || "이름 없는 열";
  switch (column.type) {
    case "select":
      return (
        <PillCell
          label={label}
          value={value || null}
          options={column.options.map((o) => ({ value: o.id, label: o.name, color: o.color }))}
          onChange={(v) => onChange(v ?? "")}
          onEdit={props.onEditOptions}
          className={className}
        />
      );
    case "checkbox":
      return (
        <span className={cn(cell, "justify-center", className)}>
          <Checkbox aria-label={label} checked={value === "1"} onCheckedChange={(on) => onChange(on ? "1" : "")} />
        </span>
      );
    case "date":
      return <DayCell label={label} value={value} onChange={onChange} className={className} />;
    case "number": {
      const n = parseNumber(value);
      return (
        <TextCell
          label={label}
          inputMode="decimal"
          value={n === undefined ? value : n.toLocaleString("ko-KR")}
          onSave={(v) => onChange(String(parseNumber(v) ?? v.trim()))}
          className={cn("text-right tabular-nums", className)}
        />
      );
    }
    case "link": {
      const url = value && safeUrl(value);
      return (
        <span className={cn("group/link flex h-full min-w-0 items-center", className)}>
          <TextCell label={label} value={value} onSave={(v) => onChange(v.trim())} />
          {url && (
            <button type="button" aria-label={`${label} 열기`} onClick={() => void openExternal(url)} className="mr-1.5 shrink-0 rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              <ExternalLink className="size-3.5" />
            </button>
          )}
        </span>
      );
    }
    default:
      return <TextCell label={label} value={value} onSave={onChange} className={className} />;
  }
}
