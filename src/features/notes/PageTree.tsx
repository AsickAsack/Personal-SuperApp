import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronRight, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { Fragment, useMemo, useRef, useState, type DragEvent } from "react";
import { useRepos } from "@/app/context";
import { openNote } from "@/app/router";
import { SidebarHeading, SidebarItem, sidebarItem, sidebarItemActive } from "@/app/Sidebar";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Hint } from "@/components/ui/tooltip";
import type { NoteSummary } from "@/data/notes";
import { cn } from "@/lib/utils";
import { NoteIcon } from "./NoteIcon";
import { flattenTree, noteTitle, type NoteTree, type TreeRow } from "./tree";
import { TrashDialog } from "./TrashDialog";
import { useNoteActions } from "./useNoteActions";

const ROW = 31;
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
  const { createNote } = useNoteActions();
  const [trashOpen, setTrashOpen] = useState(false);
  const rows = useMemo(() => flattenTree(tree, expanded), [tree, expanded]);
  const scroller = useRef<HTMLDivElement>(null);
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
    const where = y < 0.25 ? "before" : y > 0.75 ? "after" : "inside";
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
    } else if (where === "after" && row.open) {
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
            <Hint label="새 페이지">
              <Button variant="ghost" size="icon-xs" aria-label="새 페이지" className="hover:bg-sidebar-accent" onClick={() => void createNote()}>
                <Plus className="!size-3.5" />
              </Button>
            </Hint>
          }
        >
          페이지
        </SidebarHeading>
        <div ref={scroller} className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
          {rows.length === 0 && <p className="px-2 py-1 text-xs leading-5 text-muted-foreground">아직 페이지가 없습니다. +를 눌러 만드세요.</p>}
          <ul className="relative" style={{ height: list.getTotalSize() }}>
            {list.getVirtualItems().map(({ index, start, key }) => {
              const row = rows[index];
              const place = drop?.id === row.note.id ? drop.where : undefined;
              return (
                <li
                  key={key}
                  className="absolute inset-x-0 top-0"
                  style={{ height: ROW, transform: `translateY(${start}px)` }}
                  draggable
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
      <SidebarItem className="mt-1 text-muted-foreground" onClick={() => setTrashOpen(true)}>
        <Trash2 /> 휴지통
        {tree.trash.length > 0 && <span className="ml-auto text-xs tabular-nums">{tree.trash.length}</span>}
      </SidebarItem>
      <TrashDialog tree={tree} open={trashOpen} onOpenChange={setTrashOpen} />
    </>
  );
}

function PageRow({ note, row, active, onToggle, dropInside }: { note: NoteSummary; row?: TreeRow; active: boolean; onToggle?: () => void; dropInside?: boolean }) {
  const { actionsFor, createNote } = useNoteActions();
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
              className={cn("z-10 -mr-1 grid size-5 shrink-0 place-items-center rounded outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring", !row.hasChildren && "invisible")}
            >
              <ChevronRight className={cn("!size-3.5 text-muted-foreground transition-transform", row.open && "rotate-90")} />
            </button>
          )}
          <button type="button" aria-current={active ? "page" : undefined} onClick={() => openNote(note.id)} className={cn("flex h-full min-w-0 flex-1 items-center gap-1.5 text-left outline-none", !row && "pl-1.5")}>
            <NoteIcon icon={note.icon} />
            <span className={cn("truncate", !note.title && "text-muted-foreground")}>{noteTitle(note)}</span>
          </button>
          <div className="hidden shrink-0 items-center pr-1 text-muted-foreground group-focus-within/row:flex group-hover/row:flex has-[[data-state=open]]:flex">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={`${noteTitle(note)} 메뉴`} className="grid size-5 place-items-center rounded outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring">
                  <MoreHorizontal className="!size-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {actions.map((a) => (
                  <Fragment key={a.id}>
                    {a.separated && <DropdownMenuSeparator />}
                    <DropdownMenuItem variant={a.destructive ? "destructive" : "default"} onSelect={a.run}>
                      <a.icon /> {a.label}
                    </DropdownMenuItem>
                  </Fragment>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <button type="button" aria-label={`${noteTitle(note)}에 하위 페이지 추가`} onClick={() => void createNote(note.id)} className="grid size-5 place-items-center rounded outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring">
              <Plus className="!size-3.5" />
            </button>
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        {actions.map((a) => (
          <Fragment key={a.id}>
            {a.separated && <ContextMenuSeparator />}
            <ContextMenuItem variant={a.destructive ? "destructive" : "default"} onSelect={a.run}>
              <a.icon /> {a.label}
            </ContextMenuItem>
          </Fragment>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}
