import { useCallback, useEffect, useRef, useState } from "react";
import { PageHeader } from "@/app/PageHeader";
import { useRoute } from "@/app/router";
import { SidebarPanel } from "@/app/Sidebar";
import { NoteTreeContext } from "./context";
import { NotesHome } from "./NotesHome";
import { LoadedNote } from "./NotePane";
import { PageTree } from "./PageTree";
import { NoteActionsProvider } from "./useNoteActions";
import { useNoteTree } from "./useNotes";

const EXPANDED = "notes-expanded";

export function NotesPage() {
  const [id] = useRoute().params;
  const tree = useNoteTree();
  const created = useRef<string>(undefined);

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(JSON.parse(localStorage.getItem(EXPANDED) ?? "[]") as string[]));
  useEffect(() => localStorage.setItem(EXPANDED, JSON.stringify([...expanded])), [expanded]);
  const toggle = useCallback((target: string, open?: boolean) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open ?? !prev.has(target)) next.add(target);
      else next.delete(target);
      return next;
    });
  }, []);

  // 연 페이지가 사이드바에 보이도록 상위 페이지를 펼친다. 사용자가 접은 것은 다음에 열 때까지 그대로 둔다.
  const ready = tree !== undefined && (!id || tree.byId.has(id));
  useEffect(() => {
    if (id && ready) tree.ancestors(id).forEach((a) => toggle(a.id, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ready]);

  return (
    <NoteTreeContext value={tree}>
      <NoteActionsProvider tree={tree} onCreated={(note) => (created.current = note.id)}>
        <SidebarPanel>{tree && <PageTree tree={tree} currentId={id} expanded={expanded} onToggle={toggle} />}</SidebarPanel>
        {id ? <LoadedNote noteId={id} autoFocus={created.current === id} /> : tree ? <NotesHome tree={tree} /> : <PageHeader title="메모" />}
      </NoteActionsProvider>
    </NoteTreeContext>
  );
}
