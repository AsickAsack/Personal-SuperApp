import { useVirtualizer } from "@tanstack/react-virtual";
import { CalendarRange, FileText, ListTree, Plus, Settings2 } from "lucide-react";
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { useGlide } from "@/components/motion";
import { Button } from "@/components/ui/button";
import type { ProjectItem, ProjectStatus } from "@/data/projects";
import { edgeScroll, elementAt, startDrag } from "@/lib/drag";
import { tagSolid, tagStyle } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { formatRange, isOverdue, PRIORITIES } from "./model";
import { AddItem } from "./TableView";
import type { ProjectViewProps } from "./view";

interface Target {
  status: string;
  before: string | null;
}

/** 상태별 칸에 카드를 놓는 보기 */
export function BoardView(props: ProjectViewProps) {
  const { data, index, actions, filter } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ item: ProjectItem; x: number; y: number; width: number; target?: Target }>();
  const orphans = index.roots.filter((i) => !index.statusOf(i));
  const columns: (ProjectStatus | null)[] = [...(orphans.length ? [null] : []), ...data.statuses];

  const start = (e: ReactPointerEvent, item: ProjectItem) => {
    const box = e.currentTarget.getBoundingClientRect();
    const grab = { x: e.clientX - box.left, y: e.clientY - box.top };
    let target: Target | undefined;
    startDrag(e, {
      onMove(ev) {
        edgeScroll(scroller.current, ev);
        const list = elementAt(ev, "[data-status]");
        if (list) {
          edgeScroll(list.querySelector<HTMLElement>("[data-scroll]"), ev);
          // 카드의 가운데보다 위에 있으면 그 카드 앞에 놓는다.
          const next = [...list.querySelectorAll<HTMLElement>("[data-card]")].find((el) => {
            const r = el.getBoundingClientRect();
            return el.dataset.card !== item.id && ev.clientY < r.top + r.height / 2;
          });
          target = { status: list.dataset.status!, before: next?.dataset.card ?? null };
        }
        setDrag({ item, x: ev.clientX - grab.x, y: ev.clientY - grab.y, width: box.width, target });
      },
      onDrop() {
        setDrag(undefined);
        if (!target) return;
        const statusId = target.status || null;
        const same = (index.statusOf(item)?.id ?? null) === statusId;
        if (filter.sort === "manual") actions.moveItem(item.id, target.before, same ? {} : { statusId });
        else if (!same) actions.patch("item", item.id, { statusId });
      },
      onCancel: () => setDrag(undefined),
      onClick: () => props.onOpen(item.id),
    });
  };

  return (
    <div ref={scroller} className={cn("flex min-h-0 flex-1 gap-3 overflow-x-auto p-4 @max-md/main:scroll-px-4", !drag && "@max-md/main:snap-x @max-md/main:snap-mandatory")}>
      {columns.map((status) => (
        <Column
          key={status?.id ?? "none"}
          {...props}
          status={status}
          items={status ? index.roots.filter((i) => index.statusOf(i)?.id === status.id) : orphans}
          dragging={drag?.item.id}
          target={drag?.target?.status === (status?.id ?? "") ? drag.target : undefined}
          onDragStart={start}
        />
      ))}
      <Button variant="ghost" size="icon-sm" aria-label="상태 편집" title="상태 편집" className="mt-1 -ml-1.5 shrink-0 text-muted-foreground" onClick={() => props.onEditLabels("status")}>
        <Settings2 />
      </Button>
      {drag && createPortal(
        <div className="pointer-events-none fixed top-0 left-0 z-50 rotate-1 opacity-90 shadow-xl" style={{ width: drag.width, transform: `translate(${drag.x}px, ${drag.y}px)` }}>
          <Card {...props} item={drag.item} />
        </div>,
        document.body,
      )}
    </div>
  );
}

function Column(
  props: ProjectViewProps & {
    status: ProjectStatus | null;
    items: ProjectItem[];
    dragging?: string;
    target?: Target;
    onDragStart: (e: ReactPointerEvent, item: ProjectItem) => void;
  },
) {
  const { status, items, target, data, actions } = props;
  const [adding, setAdding] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const list = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 92,
    getItemKey: (i) => items[i].id,
    gap: 8,
    overscan: 6,
  });
  const cards = useRef<HTMLDivElement>(null);
  useGlide(cards, props.index);
  const line = <span className="absolute inset-x-0 -top-[5px] h-0.5 rounded-full bg-primary" />;

  return (
    <section data-status={status?.id ?? ""} aria-label={status?.name ?? "상태 없음"} className="flex min-w-60 max-w-80 flex-1 snap-start @max-md/main:min-w-[78cqw] flex-col rounded-lg bg-muted/60">
      <header className="flex h-10 shrink-0 items-center gap-2 px-3 text-sm">
        <span className="size-2.5 rounded-full" style={{ backgroundColor: status ? tagSolid(status.color) : "var(--muted-foreground)" }} />
        <span className="truncate font-medium">{status ? status.name || "이름 없음" : "상태 없음"}</span>
        <span className="text-muted-foreground tabular-nums">{items.length}</span>
        <Button variant="ghost" size="icon-xs" aria-label={`${status?.name ?? "상태 없음"}에 작업 추가`} className="-mr-1 ml-auto text-muted-foreground" onClick={() => setAdding(true)}>
          <Plus />
        </Button>
      </header>
      <div ref={scroller} data-scroll className="min-h-0 flex-1 overflow-y-auto px-2 pt-1.5 pb-2">
        {adding && (
          <div className="mb-2 h-10 rounded-md border bg-card" onBlur={() => setAdding(false)}>
            <Autofocus>
              <AddItem label="작업 이름" onAdd={(title) => actions.addItem({ title, groupId: data.groups[0].id, statusId: status?.id ?? null })} />
            </Autofocus>
          </div>
        )}
        <div ref={cards} className="relative" style={{ height: list.getTotalSize() }}>
          {list.getVirtualItems().map((v) => {
            const item = items[v.index];
            return (
              <div key={v.key} ref={list.measureElement} data-index={v.index} className="absolute inset-x-0 top-0" style={{ transform: `translateY(${v.start}px)` }}>
                {target?.before === item.id && line}
                <div
                  role="button"
                  tabIndex={0}
                  data-card={item.id}
                  onPointerDown={(e) => props.onDragStart(e, item)}
                  onKeyDown={(e) => e.key === "Enter" && props.onOpen(item.id)}
                  className={cn("rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring touch:select-none", props.dragging === item.id && "opacity-40", props.openId === item.id && "ring-2 ring-ring")}
                >
                  <Card {...props} item={item} />
                </div>
              </div>
            );
          })}
        </div>
        {target && target.before === null && <div className="relative mt-2.5">{line}</div>}
      </div>
    </section>
  );
}

const Autofocus = ({ children }: { children: React.ReactNode }) => (
  <div className="h-full" ref={(el) => el?.querySelector("input")?.focus()}>
    {children}
  </div>
);

function Card({ item, data, index }: ProjectViewProps & { item: ProjectItem }) {
  const kids = index.children(item.id);
  const notes = index.noteCount(item.id);
  const range = formatRange(item.startDate, item.dueDate);
  const priority = PRIORITIES.find((p) => p.value === item.priority);
  const group = data.groups.find((g) => g.id === item.groupId);
  const done = index.isDone(item);
  return (
    <div className="flex flex-col gap-2 rounded-md border bg-card p-2.5 text-left text-sm text-card-foreground transition-[border-color,box-shadow] hover:shadow-sm hover:border-ring/50">
      <span className={cn("line-clamp-3 font-medium", done && "text-muted-foreground")}>{item.title || "제목 없음"}</span>
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-muted-foreground tabular-nums [&_svg]:size-3.5">
        {priority && (
          <span className="rounded px-1.5 py-0.5 font-medium" style={tagStyle(priority.color)}>
            {priority.label}
          </span>
        )}
        {range && (
          <span className={cn("flex items-center gap-1", isOverdue(item, done) && "text-destructive")}>
            <CalendarRange /> {range}
          </span>
        )}
        {kids.length > 0 && (
          <span className="flex items-center gap-1" title="하위 작업">
            <ListTree /> {kids.filter(index.isDone).length}/{kids.length}
          </span>
        )}
        {notes > 0 && (
          <span className="flex items-center gap-1" title="연결한 메모">
            <FileText /> {notes}
          </span>
        )}
        {group && data.groups.length > 1 && <span className="truncate">{group.name}</span>}
      </span>
    </div>
  );
}
