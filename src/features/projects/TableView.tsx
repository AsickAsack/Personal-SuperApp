import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown, ChevronRight, FileText, GripVertical, ListTree, MoreHorizontal, PanelRightOpen, Plus } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ColorPicker } from "@/components/ColorPicker";
import { useGlide } from "@/components/motion";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ColumnType, ProjectColumn, ProjectGroup, ProjectItem } from "@/data/projects";
import { edgeScroll, elementAt, startDrag } from "@/lib/drag";
import { TOUCH, useNarrow } from "@/lib/screen";
import { tagSolid, tagStyle, type TagColor } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { CustomCell, PillCell, PriorityCell, RangeCell, TextCell } from "./cells";
import { COLUMN_TYPES, isFiltering, isOverdue, numberSum, formatRange, PRIORITIES } from "./model";
import type { ProjectViewProps } from "./view";

type Row =
  | { type: "group"; key: string; group: ProjectGroup; items: ProjectItem[] }
  | { type: "item"; key: string; group: ProjectGroup; item: ProjectItem; sub: boolean }
  | { type: "add"; key: string; group: ProjectGroup; parentId: string | null }
  | { type: "summary"; key: string; group: ProjectGroup; items: ProjectItem[] }
  | { type: "add-group"; key: string };
const LINE = TOUCH ? 44 : 36;
const HEIGHT = { group: 52, item: LINE, add: LINE, summary: 40, "add-group": 60 } as const;

/** 이보다 좁은 칸에서는 열을 나누지 않고 작업마다 두 줄로 보여 준다. 나머지 열은 작업을 열어 고친다. */
const COMPACT = 560;
const COMPACT_ITEM = 58;

const CUSTOM_WIDTH: Record<ColumnType, number> = { text: 160, number: 120, select: 130, date: 120, checkbox: 90, link: 170 };

export function TableView(props: ProjectViewProps) {
  const { data, index, actions, filter } = props;
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [drop, setDrop] = useState<{ id: string; target: Drop }>();
  const [newGroup, setNewGroup] = useState<string>();
  const scroller = useRef<HTMLDivElement>(null);
  const compact = useNarrow(scroller, COMPACT);
  const toggle = (set: ReadonlySet<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };

  const rows = useMemo(() => {
    const result: Row[] = [];
    for (const group of data.groups) {
      const items = index.roots.filter((i) => i.groupId === group.id);
      if (isFiltering(filter) && !items.length) continue;
      result.push({ type: "group", key: group.id, group, items });
      if (collapsed.has(group.id)) continue;
      for (const item of items) {
        result.push({ type: "item", key: item.id, group, item, sub: false });
        if (!expanded.has(item.id)) continue;
        for (const child of index.children(item.id)) result.push({ type: "item", key: child.id, group, item: child, sub: true });
        result.push({ type: "add", key: `add:${item.id}`, group, parentId: item.id });
      }
      result.push({ type: "add", key: `add:${group.id}`, group, parentId: null });
      if (items.length && !compact) result.push({ type: "summary", key: `sum:${group.id}`, group, items });
    }
    if (!isFiltering(filter)) result.push({ type: "add-group", key: "add-group" });
    return result;
  }, [data.groups, index, filter, collapsed, expanded, compact]);

  const body = useRef<HTMLDivElement>(null);
  useGlide(body, rows);
  const list = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) => (compact && rows[i].type === "item" ? COMPACT_ITEM : HEIGHT[rows[i].type]),
    getItemKey: (i) => rows[i].key,
    overscan: 12,
    scrollMargin: 0,
  });
  useLayoutEffect(() => list.measure(), [list, compact]);

  const name = useNarrow(scroller, 700) ? 224 : 320;
  const template = `minmax(${name}px, 1fr) 124px 96px 176px ${data.columns.map((c) => `${CUSTOM_WIDTH[c.type]}px`).join(" ")} 48px`;
  const minWidth = name + 124 + 96 + 176 + data.columns.reduce((w, c) => w + CUSTOM_WIDTH[c.type], 0) + 48;
  const canDrag = filter.sort === "manual";

  const drag = (e: ReactPointerEvent, item: ProjectItem) => {
    e.preventDefault();
    let target: Drop | undefined;
    startDrag(e, {
      onMove(ev) {
        edgeScroll(scroller.current, ev);
        const el = elementAt(ev, "[data-drop]");
        if (el) {
          const over = JSON.parse(el.dataset.drop!) as Drop;
          const r = el.getBoundingClientRect();
          // 줄의 아래쪽 절반에 놓으면 다음 줄 앞으로 본다.
          target = over.before && ev.clientY > r.top + r.height / 2 ? { groupId: over.groupId, before: over.next ?? null } : { ...over, next: undefined };
        }
        setDrop(target && { id: item.id, target });
      },
      onDrop() {
        setDrop(undefined);
        if (target) actions.moveItem(item.id, target.before, target.groupId === item.groupId ? {} : { groupId: target.groupId });
      },
      onCancel: () => setDrop(undefined),
    });
  };

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable]">
      <div style={{ minWidth: compact ? undefined : minWidth }} className="px-4 pb-10">
        {!compact && <div className="sticky top-0 z-20 grid h-9 border-b bg-background text-xs text-muted-foreground" style={{ gridTemplateColumns: template }}>
          <span className="sticky left-0 z-10 flex items-center bg-background pl-9">작업</span>
          <button type="button" className="flex items-center justify-center rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" onClick={() => props.onEditLabels("status")}>
            상태
          </button>
          <span className="flex items-center justify-center">우선순위</span>
          <span className="flex items-center justify-center">기간</span>
          {data.columns.map((c, i) => (
            <ColumnHead key={c.id} column={c} first={i === 0} last={i === data.columns.length - 1} {...props} />
          ))}
          <AddColumn {...props} />
        </div>}

        <div ref={body} className="relative" style={{ height: list.getTotalSize() }}>
          {list.getVirtualItems().map((v) => {
            const row = rows[v.index];
            const place = { height: v.size, transform: `translateY(${v.start}px)` };
            switch (row.type) {
              case "group": {
                const open = !collapsed.has(row.group.id);
                const first = row.items[0];
                return (
                  <div
                    key={v.key}
                    style={place}
                    data-drop={JSON.stringify({ groupId: row.group.id, before: first?.id ?? null, next: first?.id } satisfies Drop)}
                    className="absolute inset-x-0 top-0 flex items-end pb-1.5"
                  >
                    <GroupHead {...props} group={row.group} items={row.items} open={open} onToggle={() => setCollapsed(toggle(collapsed, row.group.id))} autoFocus={newGroup === row.group.id} />
                  </div>
                );
              }
              case "item": {
                const { item, sub } = row;
                const done = index.isDone(item);
                const kids = sub ? [] : index.children(item.id);
                const siblings = sub ? [] : index.roots.filter((i) => i.groupId === item.groupId && i.id !== drop?.id);
                const next = siblings[siblings.findIndex((i) => i.id === item.id) + 1]?.id ?? null;
                const marked = !!drop && !sub && drop.target.groupId === item.groupId && drop.target.before === item.id;
                if (compact) {
                  return (
                    <div
                      key={v.key}
                      data-item={item.id}
                      data-drop={sub ? undefined : JSON.stringify({ groupId: item.groupId, before: item.id, next } satisfies Drop)}
                      style={place}
                      className={cn("absolute inset-x-0 top-0 border-b", drop?.id === item.id && "opacity-40", marked && "shadow-[inset_0_2px_0_var(--primary)]")}
                    >
                      <CompactItem {...props} item={item} color={row.group.color} kids={kids} sub={sub} open={expanded.has(item.id)} onToggle={() => setExpanded(toggle(expanded, item.id))} onDrag={canDrag && !sub ? (e) => drag(e, item) : undefined} />
                    </div>
                  );
                }
                return (
                  <div
                    key={v.key}
                    data-item={item.id}
                    data-drop={sub ? undefined : JSON.stringify({ groupId: item.groupId, before: item.id, next } satisfies Drop)}
                    style={{ ...place, gridTemplateColumns: template }}
                    className={cn(
                      "group/row absolute inset-x-0 top-0 grid border-b *:border-r [&>*:last-child]:border-r-0",
                      drop?.id === item.id && "opacity-40",
                      marked && "shadow-[inset_0_2px_0_var(--primary)]",
                    )}
                  >
                    <div
                      className={cn(
                        "sticky left-0 z-10 flex min-w-0 items-center bg-background",
                        props.openId === item.id ? "bg-accent" : "group-hover/row:bg-[color-mix(in_oklab,var(--accent)_50%,var(--background))]",
                      )}
                      style={{ boxShadow: `inset 4px 0 0 ${tagSolid(row.group.color)}` }}
                    >
                      <span
                        aria-hidden
                        onPointerDown={canDrag && !sub ? (e) => drag(e, item) : undefined}
                        className={cn("ml-1 flex h-full w-4 shrink-0 items-center justify-center text-muted-foreground/70 opacity-0", canDrag && !sub && "cursor-grab group-hover/row:opacity-100")}
                      >
                        <GripVertical className="size-3.5" />
                      </span>
                      {sub ? (
                        <span className="w-8 shrink-0" />
                      ) : (
                        <button
                          type="button"
                          aria-label={expanded.has(item.id) ? "하위 작업 접기" : "하위 작업 펼치기"}
                          aria-expanded={expanded.has(item.id)}
                          onClick={() => setExpanded(toggle(expanded, item.id))}
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground outline-none hover:bg-accent focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
                            !kids.length && !expanded.has(item.id) && "opacity-0 group-hover/row:opacity-100 touch:opacity-100",
                          )}
                        >
                          <ChevronRight className={cn("size-3.5 transition-transform", expanded.has(item.id) && "rotate-90")} />
                        </button>
                      )}
                      <TextCell
                        label="작업 이름"
                        value={item.title}
                        placeholder="제목 없음"
                        onSave={(title) => actions.patch("item", item.id, { title: title.trim() })}
                        className={cn("flex-1 truncate px-1.5", done && "text-muted-foreground line-through decoration-muted-foreground/50")}
                      />
                      {kids.length > 0 && (
                        <Meta icon={<ListTree />} label="하위 작업">
                          {kids.filter(index.isDone).length}/{kids.length}
                        </Meta>
                      )}
                      {index.noteCount(item.id) > 0 && (
                        <Meta icon={<FileText />} label="연결한 메모">
                          {index.noteCount(item.id)}
                        </Meta>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`${item.title || "제목 없음"} 열기`}
                        className="mr-1 text-muted-foreground opacity-0 group-hover/row:opacity-100 touch:opacity-100 focus-visible:opacity-100"
                        onClick={() => props.onOpen(item.id)}
                      >
                        <PanelRightOpen />
                      </Button>
                    </div>
                    <StatusCell {...props} item={item} />
                    <PriorityCell value={item.priority} onChange={(priority) => actions.patch("item", item.id, { priority })} />
                    <RangeCell item={item} overdue={isOverdue(item, done)} onChange={(value) => actions.patch("item", item.id, value)} />
                    {data.columns.map((c) => (
                      <CustomCell
                        key={c.id}
                        column={c}
                        value={data.values[`${item.id}:${c.id}`] ?? ""}
                        onChange={(value) => actions.setValue(item.id, c.id, value)}
                        onEditOptions={() => props.onEditLabels(c.id)}
                      />
                    ))}
                    <span />
                  </div>
                );
              }
              case "add":
                return (
                  <div
                    key={v.key}
                    style={place}
                    data-drop={row.parentId ? undefined : JSON.stringify({ groupId: row.group.id, before: null } satisfies Drop)}
                    className={cn("absolute inset-x-0 top-0 flex border-b", drop && !row.parentId && drop.target.groupId === row.group.id && drop.target.before === null && "shadow-[inset_0_2px_0_var(--primary)]")}
                  >
                    <div className={cn("sticky left-0", compact ? "w-full" : "w-80", row.parentId ? "pl-12" : "pl-9")} style={{ boxShadow: `inset 4px 0 0 color-mix(in oklab, ${tagSolid(row.group.color)} 40%, transparent)` }}>
                      <AddItem
                        label={row.parentId ? "하위 작업 추가" : "작업 추가"}
                        onAdd={(title) => actions.addItem({ title, groupId: row.group.id, parentId: row.parentId })}
                      />
                    </div>
                  </div>
                );
              case "summary":
                return (
                  <div key={v.key} style={{ ...place, gridTemplateColumns: template }} className="absolute inset-x-0 top-0 grid items-center text-sm">
                    <span className="sticky left-0" />
                    <StatusBar items={row.items} {...props} className="mx-1.5" />
                    <span />
                    <span className="text-center text-xs text-muted-foreground tabular-nums">{spanOf(row.items)}</span>
                    {data.columns.map((c) => (
                      <span key={c.id} className="truncate px-2 text-right text-xs text-muted-foreground tabular-nums">
                        {c.type === "number" && `합계 ${numberSum(c, row.items, data.values).toLocaleString("ko-KR")}`}
                      </span>
                    ))}
                    <span />
                  </div>
                );
              case "add-group":
                return (
                  <div key={v.key} style={place} className="absolute inset-x-0 top-0 flex items-end">
                    <Button variant="outline" size="sm" className="sticky left-0" onClick={() => setNewGroup(actions.add("group", { name: "새 묶음", color: "teal" }))}>
                      <Plus /> 묶음 추가
                    </Button>
                  </div>
                );
            }
          })}
        </div>
        {!rows.length && <p className="py-8 text-sm text-muted-foreground">조건에 맞는 작업이 없습니다.</p>}
      </div>
    </div>
  );
}

/** 좁은 칸의 작업 한 줄. 누르면 상세가 열리고, 길게 눌러 끌면 순서를 바꾼다. */
function CompactItem(props: ProjectViewProps & { item: ProjectItem; color: TagColor; kids: ProjectItem[]; sub: boolean; open: boolean; onToggle: () => void; onDrag?: (e: ReactPointerEvent) => void }) {
  const { item, index, kids, sub, open } = props;
  const done = index.isDone(item);
  const priority = PRIORITIES.find((p) => p.value === item.priority);
  const range = formatRange(item.startDate, item.dueDate);
  const notes = index.noteCount(item.id);
  return (
    <div className={cn("flex h-full items-center", props.openId === item.id && "bg-accent")} style={{ boxShadow: `inset 4px 0 0 ${tagSolid(props.color)}` }}>
      {kids.length > 0 ? (
        <button type="button" aria-label={open ? "하위 작업 접기" : "하위 작업 펼치기"} aria-expanded={open} onClick={props.onToggle} className="ml-1 flex h-full w-8 shrink-0 items-center justify-center text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
        </button>
      ) : (
        <span className={cn("shrink-0", sub ? "w-9" : "w-3")} />
      )}
      <button type="button" onPointerDown={props.onDrag} onClick={() => props.onOpen(item.id)} className="flex h-full min-w-0 flex-1 flex-col justify-center gap-1 text-left text-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
        <span className={cn("w-full truncate px-1", done && "text-muted-foreground line-through decoration-muted-foreground/50")}>{item.title || "제목 없음"}</span>
        {(priority || range || kids.length > 0 || notes > 0) && (
          <span className="flex w-full items-center gap-2 overflow-hidden px-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {priority && <span className="rounded px-1 font-medium" style={tagStyle(priority.color)}>{priority.label}</span>}
            {range && <span className={cn(isOverdue(item, done) && "text-destructive")}>{range}</span>}
            {kids.length > 0 && <Meta icon={<ListTree />} label="하위 작업">{kids.filter(index.isDone).length}/{kids.length}</Meta>}
            {notes > 0 && <Meta icon={<FileText />} label="연결한 메모">{notes}</Meta>}
          </span>
        )}
      </button>
      <div className="h-full w-22 shrink-0">
        <StatusCell {...props} item={item} />
      </div>
    </div>
  );
}

interface Drop {
  groupId: string;
  /** 이 작업 앞에 놓는다. null이면 맨 끝 */
  before: string | null;
  next?: string | null;
}

export function StatusCell({ data, actions, onEditLabels, item, className }: ProjectViewProps & { item: ProjectItem; className?: string }) {
  return (
    <PillCell
      label="상태"
      value={data.statuses.some((s) => s.id === item.statusId) ? item.statusId : null}
      options={data.statuses.map((s) => ({ value: s.id, label: s.name, color: s.color }))}
      onChange={(statusId) => actions.patch("item", item.id, { statusId })}
      onEdit={() => onEditLabels("status")}
      className={className}
    />
  );
}

/** 상태별 비율 막대 */
export function StatusBar({ items, data, index, className }: Pick<ProjectViewProps, "data" | "index"> & { items: ProjectItem[]; className?: string }) {
  const parts = [...data.statuses]
    .reverse()
    .map((s) => ({ s, n: items.filter((i) => index.statusOf(i)?.id === s.id).length }))
    .filter((p) => p.n);
  const label = parts.map(({ s, n }) => `${s.name} ${n}`).join(", ");
  return (
    <div role="img" aria-label={label} title={label} className={cn("flex h-2 gap-px overflow-hidden rounded-full bg-muted", className)}>
      {parts.map(({ s, n }) => (
        <span key={s.id} className="transition-[flex-grow] duration-300 ease-soft" style={{ flexGrow: n, backgroundColor: s.color === "gray" ? "color-mix(in oklab, var(--tag-gray) 35%, transparent)" : tagSolid(s.color) }} />
      ))}
      {items.length > parts.reduce((a, p) => a + p.n, 0) && <span style={{ flexGrow: items.length - parts.reduce((a, p) => a + p.n, 0) }} />}
    </div>
  );
}

function spanOf(items: ProjectItem[]) {
  const days = items.flatMap((i) => [i.startDate, i.dueDate]).filter((d) => d !== null).sort();
  return formatRange(days[0] ?? null, days.at(-1) ?? null);
}

function Meta({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <span title={label} className="mr-1.5 flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums [&>svg]:size-3.5">
      {icon}
      <span className="sr-only">{label}</span>
      {children}
    </span>
  );
}

export function AddItem({ label, onAdd, className }: { label: string; onAdd: (title: string) => void; className?: string }) {
  const [title, setTitle] = useState("");
  const add = () => {
    if (title.trim()) onAdd(title.trim().normalize("NFC"));
    setTitle("");
  };
  return (
    <input
      value={title}
      onChange={(e) => setTitle(e.target.value)}
      onBlur={add}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Enter") add();
        if (e.key === "Escape") {
          e.stopPropagation();
          setTitle("");
        }
      }}
      placeholder={`+ ${label}`}
      aria-label={label}
      className={cn("h-full w-full rounded-sm bg-transparent px-1.5 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-inset", className)}
    />
  );
}

function GroupHead(props: ProjectViewProps & { group: ProjectGroup; items: ProjectItem[]; open: boolean; onToggle: () => void; autoFocus: boolean }) {
  const { group, items, open, data, actions, index } = props;
  const at = data.groups.findIndex((g) => g.id === group.id);
  return (
    <div className="group/head sticky left-0 flex h-8 items-center gap-1">
      <button
        type="button"
        aria-label={open ? "묶음 접기" : "묶음 펼치기"}
        aria-expanded={open}
        onClick={props.onToggle}
        className="flex size-6 items-center justify-center rounded outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        style={{ color: tagSolid(group.color) }}
      >
        <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
      </button>
      <span className="grid" style={{ color: `var(--tag-${group.color}-fg)` }}>
        <span aria-hidden className="invisible col-start-1 row-start-1 min-w-16 px-1.5 text-base font-semibold whitespace-pre">{group.name}</span>
        <span className="col-start-1 row-start-1 min-w-0">
          <TextCell
            label="묶음 이름"
            autoFocus={props.autoFocus}
            value={group.name}
            required
            onSave={(name) => actions.patch("group", group.id, { name })}
            className="rounded px-1.5 text-base font-semibold"
          />
        </span>
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {items.filter(index.isDone).length}/{items.length} 완료
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label={`${group.name} 메뉴`} className="text-muted-foreground opacity-0 group-hover/head:opacity-100 touch:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-44">
          <div className="p-2">
            <ColorPicker value={group.color} onChange={(color) => actions.patch("group", group.id, { color })} />
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={at === 0} onSelect={() => actions.shift("group", group.id, -1)}>
            위로 옮기기
          </DropdownMenuItem>
          <DropdownMenuItem disabled={at === data.groups.length - 1} onSelect={() => actions.shift("group", group.id, 1)}>
            아래로 옮기기
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger disabled={data.groups.length === 1}>묶음 삭제</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem variant="destructive" onSelect={() => actions.remove("group", group.id)}>
                작업 {data.items.filter((i) => i.groupId === group.id && !i.parentId).length}개도 함께 삭제
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ColumnHead({ column, first, last, actions, onEditLabels }: ProjectViewProps & { column: ProjectColumn; first: boolean; last: boolean }) {
  return (
    <div className="group/col flex min-w-0 items-center">
      <TextCell label="열 이름" value={column.name} required onSave={(name) => actions.patch("column", column.id, { name })} className="px-1 text-center text-xs" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label={`${column.name} 열 메뉴`} className="-ml-6 opacity-0 group-hover/col:bg-background group-hover/col:opacity-100 touch:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100">
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {column.type === "select" && <DropdownMenuItem onSelect={() => onEditLabels(column.id)}>라벨 편집</DropdownMenuItem>}
          <DropdownMenuItem disabled={first} onSelect={() => actions.shift("column", column.id, -1)}>
            왼쪽으로 옮기기
          </DropdownMenuItem>
          <DropdownMenuItem disabled={last} onSelect={() => actions.shift("column", column.id, 1)}>
            오른쪽으로 옮기기
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>열 삭제</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem variant="destructive" onSelect={() => actions.remove("column", column.id)}>
                적은 값도 함께 삭제
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function AddColumn({ actions, onEditLabels }: ProjectViewProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label="열 추가" className="m-auto">
          <Plus />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {(Object.keys(COLUMN_TYPES) as ColumnType[]).map((type) => (
          <DropdownMenuItem
            key={type}
            onSelect={() => {
              const id = actions.add("column", { type, name: COLUMN_TYPES[type], options: [] });
              if (type === "select") onEditLabels(id);
            }}
          >
            {COLUMN_TYPES[type]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
