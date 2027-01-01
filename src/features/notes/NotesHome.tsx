import { Plus } from "lucide-react";
import { PageHeader } from "@/app/PageHeader";
import { openNote } from "@/app/router";
import { Button } from "@/components/ui/button";
import { formatWhen } from "@/lib/formatWhen";
import { BookCover } from "./Cover";
import { NoteIcon } from "./NoteIcon";
import { noteTitle, recentPages, type NoteTree } from "./tree";
import { useNoteActions } from "./useNoteActions";

export function NotesHome({ tree }: { tree: NoteTree }) {
  const { createNote, createGroup } = useNoteActions();
  const recent = recentPages(tree).slice(0, 20);
  const groups = (tree.children.get(null) ?? []).filter((n) => n.kind === "group");
  return (
    <>
      <PageHeader title="메모" />
      <div className="min-h-0 flex-1 animate-page overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-6 pt-8 pb-16">
          <section aria-label="그룹" className="mb-10">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">그룹</h2>
              <Button variant="outline" size="sm" onClick={createGroup}>
                <Plus /> 새 그룹
              </Button>
            </div>
            {groups.length === 0 && <p className="text-sm text-muted-foreground">일기, 업무처럼 메모를 나눠 담고 표지를 입혀 보세요.</p>}
            <div className="stagger grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-x-5 gap-y-6">
              {groups.map((g) => (
                <button key={g.id} type="button" onClick={() => openNote(g.id)} className="group/book min-w-0 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <BookCover cover={g.cover} icon={g.icon} locked={g.locked} className="w-full transition-transform duration-200 ease-soft group-hover/book:-translate-y-1" />
                  <span className="mt-2 block truncate text-sm font-medium">{noteTitle(g)}</span>
                  <span className="block text-xs text-muted-foreground">{g.locked ? "잠김" : `${(tree.children.get(g.id)?.length ?? 0).toLocaleString()}개`}</span>
                </button>
              ))}
            </div>
          </section>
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
