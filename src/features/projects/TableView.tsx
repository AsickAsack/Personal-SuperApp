import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown, ChevronRight, FileText, GripVertical, ListTree, MoreHorizontal, PanelRightOpen, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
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
  /** root는 이 줄이 속한 최상위 작업 */
  | { type: "item"; key: string; group: ProjectGroup; item: ProjectItem; depth: number; open: boolean; root: ProjectItem }
  | { type: "add"; key: string; group: ProjectGroup; parentId: string | null; depth: number; last: boolean }
  | { type: "summary"; key: string; group: ProjectGroup; items: ProjectItem[] }
  | { type: "add-group"; key: string };
const LINE = TOUCH ? 44 : 36;
const HEIGHT = { group: 64, item: LINE, add: LINE, summary: LINE, "add-group": 64 } as const;

/** 이보다 좁은 칸에서는 열을 나누지 않고 작업마다 두 줄로 보여 준다. 나머지 열은 작업을 열어 고친다. */
const COMPACT = 560;
const COMPACT_ITEM = 58;

/** 단계마다 들여쓰는 폭. 아주 깊은 단계는 이름이 보이도록 MAX_INDENT에서 멈춘다. */
const STEP = { wide: 22, compact: 16 } as const;
/** 최상위 작업의 펼치기 단추 가운데. 하위로 내려가는 줄이 여기서 시작한다. */
const TRUNK = { wide: 30, compact: 20 } as const;
const MAX_INDENT = 6;
const indentOf = (depth: number, size: keyof typeof STEP) => Math.min(depth, MAX_INDENT) * STEP[size];

const CUSTOM_WIDTH: Record<ColumnType, number> = { text: 160, number: 120, select: 130, date: 120, checkbox: 90, link: 170 };

export function TableView(props: ProjectViewProps) {
  const { data, index, actions, filter } = props;
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [drop, setDrop] = useState<{ id: string; target: Drop }>();
  const [newGroup, setNewGroup] = useState<string>();
  /** 방금 누른 하위 작업 추가. 같은 작업에서 다시 눌러도 입력 칸으로 가도록 매번 새 값이다. */
  const [adding, setAdding] = useState<{ parentId: string; at: number }>();
  const scroller = useRef<HTMLDivElement>(null);
  const compact = useNarrow(scroller, COMPACT);
  const toggle = (set: ReadonlySet<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };

  const rows = useMemo(() => {
    const result: Row[] = [];
    const isOpen = (i: ProjectItem) => expanded.has(i.id) || index.hitBelow(i);
    for (const group of data.groups) {
      const items = index.roots.filter((i) => i.groupId === group.id);
      if (isFiltering(filter) && !items.length) continue;
      result.push({ type: "group", key: group.id, group, items });
      if (collapsed.has(group.id)) continue;
      for (const root of items) {
        // 펼친 작업마다 그 아래 맨 끝에 추가 줄을 둔다. 단계를 잇는 줄이 여기서 끝난다.
        const push = (item: ProjectItem, depth: number) => {
          const open = isOpen(item);
          result.push({ type: "item", key: item.id, group, item, depth, open, root });
          if (!open) return;
          for (const child of index.children(item.id)) push(child, depth + 1);
          result.push({ type: "add", key: `add:${item.id}`, group, parentId: item.id, depth: depth + 1, last: false });
        };
        push(root, 0);
      }
      const sums = !compact && items.length > 0 && data.columns.some((c) => c.type === "number");
      result.push({ type: "add", key: `add:${group.id}`, group, parentId: null, depth: 0, last: !sums });
      if (sums) result.push({ type: "summary", key: `sum:${group.id}`, group, items });
    }
    if (!isFiltering(filter)) result.push({ type: "add-group", key: "add-group" });
    return result;
  }, [data.groups, data.columns, index, filter, collapsed, expanded, compact]);

  // 다른 화면이나 상세에서 하위 작업을 열면 표에서도 그 줄이 보이게 위 작업들을 펼친다.
  const { openId } = props;
  const opened = data.items.find((i) => i.id === openId);
  const path = opened ? index.ancestors(opened).map((i) => i.id).join() : "";
  useEffect(() => {
    if (path) setExpanded((now) => new Set([...now, ...path.split(",")]));
  }, [path]);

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
  useEffect(() => {
    const at = adding ? rows.findIndex((r) => r.key === `add:${adding.parentId}`) : -1;
    if (at >= 0) list.scrollToIndex(at);
  }, [adding]);

  // 깊이 펼칠수록 이름 칸을 넓혀 들여쓴 이름이 잘리지 않게 한다.
  const deepest = rows.reduce((d, r) => (r.type === "item" ? Math.max(d, r.depth) : d), 0);
  const name = (useNarrow(scroller, 700) ? 224 : 320) + indentOf(Math.max(0, deepest - 1), "wide");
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

  const size = compact ? "compact" : "wide";
  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable]">
      <div style={{ minWidth: compact ? undefined : minWidth }} className="px-4 pb-10">
        {!compact && <div className="sticky top-0 z-20 grid h-9 border-x border-b border-x-transparent bg-background text-xs text-muted-foreground" style={{ gridTemplateColumns: template }}>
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
                    className="absolute inset-x-0 top-0 pt-4"
                  >
                    <GroupHead {...props} compact={compact} group={row.group} items={row.items} open={open} onToggle={() => setCollapsed(toggle(collapsed, row.group.id))} autoFocus={newGroup === row.group.id} />
                  </div>
                );
              }
              case "item": {
                const { item, depth, open } = row;
                const sub = depth > 0;
                const done = index.isDone(item);
                const kids = index.children(item.id);
                // 하위 작업 위에 놓으면 그 최상위 작업의 다음 자리로 본다.
                const siblings = index.roots.filter((i) => i.groupId === row.root.groupId && i.id !== drop?.id);
                const next = siblings[siblings.findIndex((i) => i.id === row.root.id) + 1]?.id ?? null;
                const dropOn: Drop = { groupId: row.root.groupId, before: sub ? next : item.id, next };
                const marked = !!drop && !sub && drop.target.groupId === item.groupId && drop.target.before === item.id;
                const color = tagSolid(row.group.color);
                const rowStyle = { ...place, ...cardStyle(row.group.color, depth) };
                if (compact) {
                  return (
                    <div
                      key={v.key}
                      data-item={item.id}
                      data-depth={depth}
                      data-drop={JSON.stringify(dropOn)}
                      style={rowStyle}
                      className={cn("absolute inset-x-0 top-0 border-x border-b bg-(--row)", drop?.id === row.root.id && "opacity-40", marked && "shadow-[inset_0_2px_0_var(--primary)]")}
                    >
                      <CompactItem {...props} item={item} color={row.group.color} kids={kids} depth={depth} open={open} onToggle={() => setExpanded(toggle(expanded, item.id))} onDrag={canDrag && !sub ? (e) => drag(e, item) : undefined} />
                    </div>
                  );
                }
                return (
                  <div
                    key={v.key}
                    data-item={item.id}
                    data-depth={depth}
                      data-drop={JSON.stringify(dropOn)}
                    style={{ ...rowStyle, gridTemplateColumns: template }}
                    className={cn(
                      "group/row absolute inset-x-0 top-0 grid border-x border-b bg-(--row) *:border-r [&>*:last-child]:border-r-0",
                      drop?.id === row.root.id && "opacity-40",
                      marked && "shadow-[inset_0_2px_0_var(--primary)]",
                    )}
                  >
                    <div
                      className={cn(
                        "sticky left-0 z-10 flex min-w-0 items-center bg-(--row)",
                        props.openId === item.id ? "bg-[color-mix(in_oklab,var(--primary)_16%,var(--row))]" : "group-hover/row:bg-[color-mix(in_oklab,var(--accent)_60%,var(--row))]",
                      )}
                      style={{ boxShadow: barOf(row.group.color, depth) }}
                    >
                      <span
                        aria-hidden
                        onPointerDown={canDrag && !sub ? (e) => drag(e, item) : undefined}
                        className={cn("ml-1 flex h-full w-4 shrink-0 items-center justify-center text-muted-foreground/70 opacity-0", canDrag && !sub && "cursor-grab group-hover/row:opacity-100")}
                      >
                        <GripVertical className="size-3.5" />
                      </span>
                      <button
                        type="button"
                        aria-label={open ? "하위 작업 접기" : "하위 작업 펼치기"}
                        aria-expanded={open}
                        onClick={() => setExpanded(toggle(expanded, item.id))}
                        style={{ marginLeft: indentOf(depth, "wide") }}
                        className={cn(
                          "z-1 flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground outline-none hover:bg-accent focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
                          !kids.length && !open && "opacity-0 group-hover/row:opacity-100 touch:opacity-100",
                        )}
                      >
                        <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
                      </button>
                      <TextCell
                        label="작업 이름"
                        value={item.title}
                        placeholder="제목 없음"
                        onSave={(title) => actions.patch("item", item.id, { title: title.trim() })}
                        className={cn("flex-1 truncate px-1.5", sub ? "text-[0.8125rem]" : "font-medium", done && "text-muted-foreground line-through decoration-muted-foreground/50")}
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
                        aria-label={`${item.title || "제목 없음"}에 하위 작업 추가`}
                        title="하위 작업 추가"
                        className="text-muted-foreground opacity-0 group-hover/row:opacity-100 touch:hidden focus-visible:opacity-100"
                        onClick={() => {
                          setExpanded(new Set([...expanded, item.id]));
                          setAdding({ parentId: item.id, at: Date.now() });
                        }}
                      >
                        <Plus />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`${item.title || "제목 없음"} 열기`}
                        className="mr-1 text-muted-foreground opacity-0 group-hover/row:opacity-100 touch:opacity-100 focus-visible:opacity-100"
                        onClick={() => props.onOpen(item.id)}
                      >
                        <PanelRightOpen />
                      </Button>
                      <Guides depth={depth} open={open} color={color} size="wide" />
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
              case "add": {
                // 추가 줄이 여러 개 이어질 수 있어 둘째 단계부터는 어디에 넣는지 적는다.
                const parent = row.depth > 1 ? data.items.find((i) => i.id === row.parentId) : undefined;
                return (
                  <div
                    key={v.key}
                    style={{ ...place, ...cardStyle(row.group.color, row.depth), borderBottomColor: row.last ? groupBorder(row.group.color) : undefined }}
                    data-drop={row.parentId ? undefined : JSON.stringify({ groupId: row.group.id, before: null } satisfies Drop)}
                    className={cn(
                      "absolute inset-x-0 top-0 flex border-x border-b bg-(--row)",
                      row.last && "overflow-clip rounded-b-lg",
                      drop && !row.parentId && drop.target.groupId === row.group.id && drop.target.before === null && "shadow-[inset_0_2px_0_var(--primary)]",
                    )}
                  >
                    <div
                      className={cn("sticky left-0", compact && "w-full")}
                      style={{
                        width: compact ? undefined : name,
                        paddingLeft: TRUNK[size] + (compact ? 10 : 6) + indentOf(row.depth, size),
                        boxShadow: barOf(row.group.color, Math.max(1, row.depth)),
                      }}
                    >
                      {row.depth > 0 && <Guides depth={row.depth} end color={tagSolid(row.group.color)} size={size} />}
                      <AddItem
                        key={adding && adding.parentId === row.parentId ? adding.at : undefined}
                        autoFocus={!!adding && adding.parentId === row.parentId}
                        label={!row.parentId ? "작업 추가" : row.depth > 1 ? `${parent?.title || "제목 없음"}에 추가` : "하위 작업 추가"}
                        onAdd={(title) => actions.addItem({ title, groupId: row.group.id, parentId: row.parentId })}
                      />
                    </div>
                  </div>
                );
              }
              case "summary":
                return (
                  <div key={v.key} style={{ ...place, ...cardStyle(row.group.color, 1), borderBottomColor: groupBorder(row.group.color), gridTemplateColumns: template }} className="absolute inset-x-0 top-0 grid items-center overflow-clip rounded-b-lg border-x border-b bg-(--row) text-xs text-muted-foreground">
                    <span className="sticky left-0 flex h-full items-center pl-9" style={{ boxShadow: barOf(row.group.color, 1) }}>합계</span>
                    <span />
                    <span />
                    <span />
                    {data.columns.map((c) => (
                      <span key={c.id} className="truncate px-2 text-right font-medium text-foreground tabular-nums">
                        {c.type === "number" && numberSum(c, row.items, data.values).toLocaleString("ko-KR")}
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

/** 묶음을 한 장의 카드로 보이게 하는 테두리와, 아래 단계일수록 묶음 색이 짙어지는 바탕(--row) */
const cardStyle = (color: TagColor, depth: number) =>
  ({
    "--row": depth ? `color-mix(in oklab, var(--tag-${color}-bg) ${Math.min(25 + depth * 20, 85)}%, var(--background))` : "var(--background)",
    borderInlineColor: groupBorder(color),
  }) as CSSProperties;
const groupBorder = (color: TagColor) => `color-mix(in oklab, ${tagSolid(color)} 35%, var(--border))`;
const barOf = (color: TagColor, depth: number) => `inset 4px 0 0 ${depth ? `color-mix(in oklab, ${tagSolid(color)} 40%, transparent)` : tagSolid(color)}`;

/** 상위 작업에서 하위 작업으로 내려오는 줄. end는 그 단계의 마지막 줄에서 꺾여 끝난다. */
function Guides({ depth, open, end, color, size }: { depth: number; open?: boolean; end?: boolean; color: string; size: keyof typeof STEP }) {
  if (!depth && !open) return null;
  const level = Math.min(depth, MAX_INDENT);
  const at = (k: number) => TRUNK[size] + k * STEP[size];
  const line = { borderColor: `color-mix(in oklab, ${color} 45%, transparent)` };
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: level }, (_, k) => (
        <span key={k} className={cn("absolute top-0 border-l-[1.5px]", end && k === level - 1 ? "h-1/2" : "-bottom-px")} style={{ left: at(k), ...line }} />
      ))}
      {level > 0 && <span className="absolute top-1/2 border-t-[1.5px]" style={{ left: at(level - 1), width: STEP[size] - 10, ...line }} />}
      {open && level < MAX_INDENT && <span className="absolute top-[calc(50%+9px)] -bottom-px border-l-[1.5px]" style={{ left: at(level), ...line }} />}
    </span>
  );
}

/** 좁은 칸의 작업 한 줄. 누르면 상세가 열리고, 길게 눌러 끌면 순서를 바꾼다. */
function CompactItem(props: ProjectViewProps & { item: ProjectItem; color: TagColor; kids: ProjectItem[]; depth: number; open: boolean; onToggle: () => void; onDrag?: (e: ReactPointerEvent) => void }) {
  const { item, index, kids, depth, open } = props;
  const done = index.isDone(item);
  const priority = PRIORITIES.find((p) => p.value === item.priority);
  const range = formatRange(item.startDate, item.dueDate);
  const notes = index.noteCount(item.id);
  return (
    <div className={cn("relative flex h-full items-center", props.openId === item.id && "bg-[color-mix(in_oklab,var(--primary)_16%,var(--row))]")} style={{ boxShadow: barOf(props.color, depth) }}>
      <Guides depth={depth} open={open} color={tagSolid(props.color)} size="compact" />
      <span className="shrink-0" style={{ width: indentOf(depth, "compact") }} />
      {kids.length > 0 ? (
        <button type="button" aria-label={open ? "하위 작업 접기" : "하위 작업 펼치기"} aria-expanded={open} onClick={props.onToggle} className="ml-1 flex h-full w-8 shrink-0 items-center justify-center text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
        </button>
      ) : (
        <span className="w-9 shrink-0" />
      )}
      <button type="button" onPointerDown={props.onDrag} onClick={() => props.onOpen(item.id)} className="flex h-full min-w-0 flex-1 flex-col justify-center gap-1 text-left text-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
        <span className={cn("w-full truncate px-1", depth ? "text-[0.8125rem]" : "font-medium", done && "text-muted-foreground line-through decoration-muted-foreground/50")}>{item.title || "제목 없음"}</span>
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

export function AddItem({ label, onAdd, autoFocus, className }: { label: string; onAdd: (title: string) => void; autoFocus?: boolean; className?: string }) {
  const [title, setTitle] = useState("");
  const add = () => {
    if (title.trim()) onAdd(title.trim().normalize("NFC"));
    setTitle("");
  };
  return (
    <input
      value={title}
      autoFocus={autoFocus}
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

function GroupHead(props: ProjectViewProps & { group: ProjectGroup; items: ProjectItem[]; open: boolean; compact: boolean; onToggle: () => void; autoFocus: boolean }) {
  const { group, items, open, data, actions, index } = props;
  const at = data.groups.findIndex((g) => g.id === group.id);
  const span = spanOf(items);
  const counts = data.statuses.filter((s) => !s.isDone).map((s) => ({ s, n: items.filter((i) => index.statusOf(i)?.id === s.id).length }));
  return (
    <div
      className={cn("h-full border", open ? "rounded-t-lg" : "rounded-lg")}
      style={{ backgroundColor: `var(--tag-${group.color}-bg)`, borderColor: groupBorder(group.color), boxShadow: barOf(group.color, 0) }}
    >
      <div className="group/head sticky left-0 flex h-full w-fit max-w-[100cqw] items-center gap-1 pl-2">
        <button
          type="button"
          aria-label={open ? "묶음 접기" : "묶음 펼치기"}
          aria-expanded={open}
          onClick={props.onToggle}
          className="flex size-6 items-center justify-center rounded outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring"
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
        {!props.compact && (
          <span className="ml-3 flex items-center gap-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums @max-3xl/main:hidden">
            {counts.map(({ s, n }) => n > 0 && (
              <span key={s.id} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: tagSolid(s.color) }} />
                {s.name} {n}
              </span>
            ))}
            {span && <span>{span}</span>}
          </span>
        )}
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
