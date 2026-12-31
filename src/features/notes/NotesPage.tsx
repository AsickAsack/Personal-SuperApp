import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeader } from "@/app/PageHeader";
import { SidebarHeading, SidebarItem, SidebarPanel } from "@/app/Sidebar";
import { useApp } from "@/app/context";
import { navigate, openNote, useRoute } from "@/app/router";
import { Button } from "@/components/ui/button";
import type { Note } from "@/data/notes";
import { NoteEditor } from "./NoteEditor";
import { noteTitle } from "./tree";
import { useNoteTree } from "./useNotes";

export function NotesPage() {
  const { repos, theme } = useApp();
  const [id] = useRoute().params;
  const tree = useNoteTree();
  const [note, setNote] = useState<Note>();
  useEffect(() => {
    let live = true;
    setNote(undefined);
    if (id) void repos.notes.get(id).then((n) => live && setNote(n));
    return () => void (live = false);
  }, [id, repos]);
  const create = async () => openNote((await repos.notes.create()).id);

  return (
    <>
      <SidebarPanel>
        <SidebarHeading action={<Button variant="ghost" size="icon-xs" aria-label="새 메모" onClick={create}><Plus /></Button>}>페이지</SidebarHeading>
        {tree?.children.get(null)?.map((n) => (
          <SidebarItem key={n.id} active={n.id === id} onClick={() => openNote(n.id)}>
            <span className="truncate">{noteTitle(n)}</span>
          </SidebarItem>
        ))}
      </SidebarPanel>
      {note ? (
        <NoteEditor key={note.id} note={note} repo={repos.notes} theme={theme} onDelete={() => repos.notes.trash(note.id).then(() => navigate("notes"))} />
      ) : (
        <PageHeader title="메모" />
      )}
    </>
  );
}
