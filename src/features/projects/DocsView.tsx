import { ExternalLink, FileText, Plus, Unlink } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { useApp } from "@/app/context";
import { openNote } from "@/app/router";
import { Button } from "@/components/ui/button";
import type { Note } from "@/data/notes";
import type { ProjectNoteLink } from "@/data/projects";
import type { NoteTree } from "@/features/notes/tree";
import { cn } from "@/lib/utils";
import { NotePicker } from "./NoteLinks";
import type { ProjectViewProps } from "./view";

const NoteEditor = lazy(() => import("@/features/notes/NoteEditor").then((m) => ({ default: m.NoteEditor })));

/** 프로젝트에 연결한 메모를 문서처럼 모아 보고 바로 고친다. */
export function DocsView(props: ProjectViewProps & { tree: NoteTree | undefined; noteId?: string; onOpenDoc: (noteId?: string) => void }) {
  const { data, actions, tree } = props;
  const own = data.notes.filter((n) => n.itemId === null);
  const fromItems = data.items
    .map((item) => ({ item, links: data.notes.filter((n) => n.itemId === item.id) }))
    .filter((x) => x.links.length);
  const selected = data.notes.find((n) => n.noteId === props.noteId) ?? own[0] ?? fromItems[0]?.links[0];

  const row = (link: ProjectNoteLink) => {
    const note = tree?.byId.get(link.noteId);
    const active = link.noteId === selected?.noteId;
    return (
      <div key={link.id} className={cn("group/doc flex h-8 shrink-0 items-center rounded-md hover:bg-accent/70", active && "bg-accent font-medium")}>
        <button type="button" aria-current={active || undefined} onClick={() => props.onOpenDoc(link.noteId)} className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {note?.icon ? <span className="w-4 text-center">{note.icon}</span> : <FileText className="size-4 shrink-0 text-muted-foreground" />}
          <span className="truncate">{note?.title || "제목 없음"}</span>
        </button>
        <Button variant="ghost" size="icon-xs" aria-label="연결 끊기" title="연결 끊기 (메모는 남습니다)" className="mr-1 text-muted-foreground opacity-0 group-hover/doc:opacity-100 focus-visible:opacity-100" onClick={() => actions.unlinkNote(link.id)}>
          <Unlink />
        </Button>
      </div>
    );
  };
  const picker = (button: React.ReactNode) => (
    <NotePicker
      tree={tree}
      exclude={own.map((n) => n.noteId)}
      onPick={(id) => void actions.linkNote(null, id).then(() => props.onOpenDoc(id))}
    >
      {button}
    </NotePicker>
  );

  return (
    <div className="flex min-h-0 flex-1 border-t">
      <div className="flex w-60 shrink-0 flex-col gap-px overflow-y-auto border-r p-2">
        <div className="flex h-7 shrink-0 items-center justify-between pr-1 pl-2 text-xs font-medium text-muted-foreground">
          프로젝트 문서
          {picker(
            <Button variant="ghost" size="icon-xs" aria-label="문서 추가">
              <Plus />
            </Button>,
          )}
        </div>
        {own.map(row)}
        {!own.length && <p className="px-2 text-sm text-muted-foreground">아직 없습니다.</p>}
        {fromItems.map(({ item, links }) => (
          <div key={item.id} className="mt-3 flex flex-col gap-px">
            <button type="button" onClick={() => props.onOpen(item.id)} className="flex h-7 items-center rounded-md px-2 text-left text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              <span className="truncate">{item.title || "제목 없음"}</span>
            </button>
            {links.map(row)}
          </div>
        ))}
      </div>
      {selected ? (
        <div className="relative min-w-0 flex-1">
          <Button variant="ghost" size="sm" className="absolute top-2 right-3 z-10 bg-background text-muted-foreground" onClick={() => openNote(selected.noteId)}>
            <ExternalLink /> 메모에서 열기
          </Button>
          <Suspense>
            <Doc key={selected.noteId} id={selected.noteId} />
          </Suspense>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-start gap-3 p-8 text-sm">
          <p className="max-w-sm text-muted-foreground">기획서, 회의록, 참고 자료를 메모로 쓰고 이 프로젝트에 모아 두세요. 메모 화면에서도 같은 내용이 보입니다.</p>
          {picker(
            <Button size="sm">
              <Plus /> 문서 추가
            </Button>,
          )}
        </div>
      )}
    </div>
  );
}

function Doc({ id }: { id: string }) {
  const { repos, theme } = useApp();
  const [note, setNote] = useState<Note>();
  useEffect(() => {
    let live = true;
    void repos.notes.get(id).then((n) => live && setNote(n));
    return () => void (live = false);
  }, [id, repos]);
  return note && <NoteEditor note={note} repo={repos.notes} theme={theme} onDelete={() => void repos.notes.trash(id)} />;
}
