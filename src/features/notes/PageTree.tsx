import { useVirtualizer } from "@tanstack/react-virtual";
import { BookPlus, ChevronRight, Lock, LockOpen, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useMemo, useRef, useState, type DragEvent } from "react";
import { useRepos } from "@/app/context";
import { openNote } from "@/app/router";
import { SidebarHeading, SidebarItem, sidebarItem, sidebarItemActive } from "@/app/Sidebar";
import { useGlide } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/components/ui/context-menu";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Hint } from "@/components/ui/tooltip";
import { canContain, type NoteSummary } from "@/data/notes";
import { TOUCH, useKeyboard } from "@/lib/screen";
import { cn } from "@/lib/utils";
import { CoverArt } from "./Cover";
import { NoteIcon } from "./NoteIcon";
import { NoteMenuItems } from "./NoteMenu";
import { flattenTree, noteTitle, type NoteTree, type TreeRow } from "./tree";
import { TrashDialog } from "./TrashDialog";
import { useNoteActions } from "./useNoteActions";

const ROW = TOUCH ? 40 : 31;
const DRAG_TYPE = "application/x-superapp-note";
type DropPlace = { id: string; where: "before" | "inside" | "after" };

interface Props {
  tree: NoteTree;
  currentId?: string;
  expanded: ReadonlySet<string>;
  onToggle: (id: string, open?: boolean) => void;
}

export function PageTree({ tree, currentId, expanded, onToggle }: Props) {
  const { notes } = useRepos();
  const { createNote, createGroup } = useNoteActions();
  const [trashOpen, setTrashOpen] = useState(false);
  const keyboard = useKeyboard();
  const rows = useMemo(() => flattenTree(tree, expanded), [tree, expanded]);
  const scroller = useRef<HTMLDivElement>(null);
  const rowList = useRef<HTMLUListElement>(null);
  useGlide(rowList, rows);
  const list = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, estimateSize: () => ROW, getItemKey: (i) => rows[i].note.id, overscan: 10 });

  const dragged = useRef<string>(undefined);
  const hoverTimer = useRef<number>(undefined);
  const [drop, setDrop] = useState<DropPlace>();
  const endDrag = () => {
    window.clearTimeout(hoverTimer.current);
    dragged.current = undefined;
    setDrop(undefined);
  };

  const onDragOver = (e: DragEvent<HTMLElement>, row: TreeRow) => {
    const id = dragged.current;
    if (!id || id === row.note.id || tree.ancestors(row.note.id).some((a) => a.id === id)) return setDrop(undefined);
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - box.top) / box.height;
    const kind = tree.byId.get(id)!.kind;
    const inside = canContain(row.note.kind, kind) && !row.note.locked;
    const beside = canContain(tree.byId.get(row.note.parentId ?? "")?.kind ?? null, kind);
    if (!inside && !beside) return setDrop(undefined);
    const edge = !beside ? 0 : inside ? 0.25 : 0.5;
    const where = y < edge ? "before" : y > 1 - edge ? "after" : "inside";
    if (drop?.id === row.note.id && drop.where === where) return;
    setDrop({ id: row.note.id, where });
    window.clearTimeout(hoverTimer.current);
    if (where === "inside" && row.hasChildren && !row.open) hoverTimer.current = window.setTimeout(() => onToggle(row.note.id, true), 700);
  };

  const onDrop = (e: DragEvent, row: TreeRow) => {
    e.preventDefault();
    const id = dragged.current;
    const where = drop?.where;
    endDrag();
    if (!id || !where) return;
    const { note } = row;
    const first = (parent: string) => tree.children.get(parent)?.find((n) => n.id !== id)?.id;
    if (where === "inside") {
      onToggle(note.id, true);
      void notes.move(id, note.id);
    } else if (where === "after" && row.open && canContain(note.kind, tree.byId.get(id)!.kind)) {
      void notes.move(id, note.id, first(note.id));
    } else {
      const parent = tree.ancestors(note.id).at(-1)?.id ?? null;
      const siblings = (tree.children.get(parent) ?? []).filter((n) => n.id !== id);
      const next = siblings[siblings.findIndex((n) => n.id === note.id) + 1]?.id;
      void notes.move(id, parent, where === "before" ? note.id : next);
    }
  };

  return (
    <>
      {tree.favorites.length > 0 && (
        <section aria-label="즐겨찾기" className="mb-3 flex max-h-48 shrink-0 flex-col">
          <SidebarHeading>즐겨찾기</SidebarHeading>
          <div className="flex flex-col gap-px overflow-y-auto">
            {tree.favorites.map((note) => (
              <PageRow key={note.id} note={note} active={note.id === currentId} />
            ))}
          </div>
        </section>
      )}
      <section aria-label="페이지" className="group/section flex min-h-0 flex-1 flex-col">
        <SidebarHeading
          action={
            <span className="flex">
              <Hint label="새 그룹">
                <Button variant="ghost" size="icon-xs" aria-label="새 그룹" className="hover:bg-sidebar-accent" onClick={createGroup}>
                  <BookPlus className="!size-3.5" />
                </Button>
              </Hint>
              <Hint label="새 페이지">
                <Button variant="ghost" size="icon-xs" aria-label="새 페이지" className="hover:bg-sidebar-accent" onClick={() => void createNote()}>
                  <Plus className="!size-3.5" />
                </Button>
              </Hint>
            </span>
          }
        >
          페이지
        </SidebarHeading>
        <div ref={scroller} className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
          {rows.length === 0 && <p className="px-2 py-1 text-xs leading-5 text-muted-foreground">아직 페이지가 없습니다. +를 눌러 만드세요.</p>}
          <ul ref={rowList} className="relative" style={{ height: list.getTotalSize() }}>
            {list.getVirtualItems().map(({ index, start, key }) => {
              const row = rows[index];
              const place = drop?.id === row.note.id ? drop.where : undefined;
              return (
                <li
                  key={key}
                  className="absolute inset-x-0 top-0"
                  style={{ height: ROW, transform: `translateY(${start}px)` }}
                  // 손가락으로 길게 누르면 메뉴가 열린다. 옮기기는 그 메뉴에 있다.
                  draggable={!TOUCH}
                  onDragStart={(e) => {
                    dragged.current = row.note.id;
                    e.dataTransfer.setData(DRAG_TYPE, row.note.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => onDragOver(e, row)}
                  onDrop={(e) => onDrop(e, row)}
                  onDragEnd={endDrag}
                >
                  <PageRow note={row.note} row={row} active={row.note.id === currentId} onToggle={() => onToggle(row.note.id)} dropInside={place === "inside"} />
                  {(place === "before" || place === "after") && (
                    <span className={cn("pointer-events-none absolute right-1 z-10 h-0.5 rounded-full bg-primary", place === "before" ? "-top-px" : "bottom-0")} style={{ left: 8 + row.depth * 14 }} />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      <SidebarItem className={cn("mt-1 text-muted-foreground", keyboard && "hidden")} onClick={() => setTrashOpen(true)}>
        <Trash2 /> 휴지통
        {tree.trash.length > 0 && <span className="ml-auto text-xs tabular-nums">{tree.trash.length}</span>}
      </SidebarItem>
      <TrashDialog tree={tree} open={trashOpen} onOpenChange={setTrashOpen} />
    </>
  );
}

function PageRow({ note, row, active, onToggle, dropInside }: { note: NoteSummary; row?: TreeRow; active: boolean; onToggle?: () => void; dropInside?: boolean }) {
  const { actionsFor, createNote } = useNoteActions();
  const { notes } = useRepos();
  const actions = actionsFor(note);
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={cn(sidebarItem, "group/row relative gap-1.5 p-0 focus-within:ring-sidebar-ring has-[>button:focus-visible]:ring-2", active && sidebarItemActive, dropInside && "bg-primary/15 hover:bg-primary/15")}
          style={{ paddingLeft: 4 + (row?.depth ?? 0) * 14 }}
        >
          {row && (
            <button
              type="button"
              aria-label={row.open ? "접기" : "펼치기"}
              aria-expanded={row.open}
              tabIndex={row.hasChildren ? 0 : -1}
              onClick={onToggle}
              className={cn("z-10 -mr-1 grid size-5 touch:h-10 touch:w-7 shrink-0 place-items-center rounded outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring", !row.hasChildren && "invisible")}
            >
              <ChevronRight className={cn("!size-3.5 text-muted-foreground transition-transform", row.open && "rotate-90")} />
            </button>
          )}
          <button type="button" aria-current={active ? "page" : undefined} onClick={() => openNote(note.id)} className={cn("flex h-full min-w-0 flex-1 items-center gap-1.5 text-left outline-none", !row && "pl-1.5")}>
            {note.kind === "group" ? <CoverArt cover={note.cover} className="h-4.5 w-3.5 shrink-0 rounded-l-[2px] rounded-r-sm border border-foreground/20" /> : <NoteIcon icon={note.icon} kind={note.kind} />}
            <span className={cn("truncate", !note.title && "text-muted-foreground", note.kind === "group" && "font-medium")}>{noteTitle(note)}</span>
            {note.locked && <Lock aria-label="잠김" className="mr-2 ml-auto !size-3.5 text-muted-foreground" />}
          </button>
          <div className="hidden touch:flex shrink-0 items-center pr-1 text-muted-foreground group-focus-within/row:flex group-hover/row:flex has-[[data-state=open]]:flex">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={`${noteTitle(note)} 메뉴`} className="grid size-5 touch:size-9 place-items-center rounded outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring">
                  <MoreHorizontal className="!size-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <NoteMenuItems actions={actions} />
              </DropdownMenuContent>
            </DropdownMenu>
            {note.hasLock && !note.locked && (
              <button type="button" aria-label={`${noteTitle(note)} 잠그기`} title="잠그기" onClick={() => notes.lock(note.id)} className="grid touch:hidden size-5 place-items-center rounded outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring">
                <LockOpen className="!size-3.5" />
              </button>
            )}
            {!note.locked && (
              <button type="button" aria-label={`${noteTitle(note)}에 하위 페이지 추가`} onClick={() => void createNote(note.id)} className="grid touch:hidden size-5 place-items-center rounded outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring">
                <Plus className="!size-3.5" />
              </button>
            )}
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <NoteMenuItems actions={actions} context />
      </ContextMenuContent>
    </ContextMenu>
  );
}
