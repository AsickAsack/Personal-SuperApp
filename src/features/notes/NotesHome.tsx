import { Plus } from "lucide-react";
import { PageHeader } from "@/app/PageHeader";
import { openNote } from "@/app/router";
import { Button } from "@/components/ui/button";
import { formatWhen } from "@/lib/formatWhen";
import { NoteIcon } from "./NoteIcon";
import { noteTitle, type NoteTree } from "./tree";
import { useNoteActions } from "./useNoteActions";

export function NotesHome({ tree }: { tree: NoteTree }) {
  const { createNote } = useNoteActions();
  const recent = [...tree.byId.values()]
    .filter((n) => !tree.isTrashed(n.id))
    .sort((a, b) => b.editedAt - a.editedAt)
    .slice(0, 20);
  return (
    <>
      <PageHeader title="메모" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-6 pt-8 pb-16">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">최근에 고친 페이지</h2>
            <Button size="sm" onClick={() => void createNote()}>
              <Plus /> 새 페이지
            </Button>
          </div>
          {recent.length === 0 && <p className="border-t py-10 text-center text-sm text-muted-foreground">첫 페이지를 만들어 보세요.</p>}
          <ul>
            {recent.map((n) => (
              <li key={n.id} className="border-t">
                <button type="button" onClick={() => openNote(n.id)} className="flex h-11 w-full items-center gap-2.5 px-2 text-left text-sm outline-none hover:bg-accent/60 focus-visible:bg-accent">
                  <NoteIcon icon={n.icon} />
                  <span className="truncate">{noteTitle(n)}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{tree.ancestors(n.id).map(noteTitle).join(" / ")}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatWhen(n.editedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
