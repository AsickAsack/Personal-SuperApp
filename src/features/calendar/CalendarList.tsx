import { ArrowRightLeft, MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { SidebarHeading } from "@/app/Sidebar";
import { ColorPicker } from "@/components/ColorPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Calendar } from "@/data/events";
import { tagSolid, type TagColor } from "@/lib/tagColors";
import { cn } from "@/lib/utils";

/** 사이드바의 캘린더 목록. 이름을 누르면 보이고 숨긴다. */
export function CalendarList(props: {
  calendars: Calendar[];
  hidden: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSave: (calendar: { id?: string; name: string; color: TagColor }) => void;
  onDelete: (calendar: Calendar) => void;
  /** 다른 공간으로 옮기기. 옮길 공간이 없으면 생략한다. */
  onMove?: (calendar: Calendar) => void;
}) {
  return (
    <div className="flex min-h-0 flex-col">
      <SidebarHeading
        action={
          <CalendarForm onSave={props.onSave}>
            <Button variant="ghost" size="icon-xs" aria-label="캘린더 추가">
              <Plus />
            </Button>
          </CalendarForm>
        }
      >
        내 캘린더
      </SidebarHeading>
      <div className="flex min-h-0 flex-col gap-px overflow-y-auto">
        {props.calendars.map((c) => {
          const shown = !props.hidden.has(c.id);
          return (
            <div key={c.id} className="group flex h-7.5 shrink-0 items-center rounded-md pr-1 hover:bg-sidebar-accent/70">
              <button
                type="button"
                role="checkbox"
                aria-checked={shown}
                onClick={() => props.onToggle(c.id)}
                className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
              >
                <span
                  className="size-3 shrink-0 rounded-[3px] border-2 transition-colors"
                  style={{ borderColor: tagSolid(c.color), backgroundColor: shown ? tagSolid(c.color) : "transparent" }}
                />
                <span className={cn("truncate", !shown && "text-muted-foreground")}>{c.name}</span>
              </button>
              <CalendarForm calendar={c} onSave={props.onSave} {...(props.calendars.length > 1 && { onDelete: () => props.onDelete(c), onMove: props.onMove && (() => props.onMove!(c)) })}>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`${c.name} 설정`}
                  className="opacity-0 group-hover:opacity-100 touch:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                >
                  <MoreHorizontal />
                </Button>
              </CalendarForm>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CalendarForm(props: {
  calendar?: Calendar;
  onSave: (calendar: { id?: string; name: string; color: TagColor }) => void;
  onDelete?: () => void;
  onMove?: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<TagColor>("teal");
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setName(props.calendar?.name ?? "");
          setColor(props.calendar?.color ?? "teal");
        }
      }}
    >
      <PopoverTrigger asChild>{props.children}</PopoverTrigger>
      <PopoverContent className="w-60">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            props.onSave({ id: props.calendar?.id, name: name.trim(), color });
            setOpen(false);
          }}
        >
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="캘린더 이름" aria-label="캘린더 이름" className="h-8" />
          <ColorPicker value={color} onChange={setColor} />
          {props.onMove && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setOpen(false);
                props.onMove!();
              }}
            >
              <ArrowRightLeft /> 다른 공간으로 옮기기
            </Button>
          )}
          <div className="flex justify-between">
            {props.onDelete ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-2 text-destructive hover:text-destructive"
                onClick={() => {
                  setOpen(false);
                  props.onDelete!();
                }}
              >
                삭제
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" size="sm" disabled={!name.trim()}>
              저장
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
