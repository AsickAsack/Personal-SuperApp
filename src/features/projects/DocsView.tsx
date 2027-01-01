import { ChevronLeft, ExternalLink, Plus, Unlink } from "lucide-react";
import { lazy, Suspense } from "react";
import { openNote } from "@/app/router";
import { Button } from "@/components/ui/button";
import type { ProjectNoteLink } from "@/data/projects";
import { NoteIcon } from "@/features/notes/NoteIcon";
import type { NoteTree } from "@/features/notes/tree";
import { cn } from "@/lib/utils";
import { LinkNote } from "./NoteLinks";
import type { ProjectViewProps } from "./view";

const NotePane = lazy(() => import("@/features/notes/NotePane").then((m) => ({ default: m.NotePane })));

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
      <div key={link.id} className={cn("group/doc flex h-8 touch:h-10 shrink-0 items-center rounded-md hover:bg-accent/70", active && "bg-accent font-medium")}>
        <button type="button" aria-current={active || undefined} onClick={() => props.onOpenDoc(link.noteId)} className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <NoteIcon icon={note?.icon} />
          <span className="truncate">{note?.title || "제목 없음"}</span>
        </button>
        <Button variant="ghost" size="icon-xs" aria-label="메모 화면에서 열기" title="메모 화면에서 열기" className="text-muted-foreground opacity-0 group-hover/doc:opacity-100 touch:opacity-100 focus-visible:opacity-100" onClick={() => openNote(link.noteId)}>
          <ExternalLink />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label="연결 끊기" title="연결 끊기 (메모는 남습니다)" className="mr-1 text-muted-foreground opacity-0 group-hover/doc:opacity-100 touch:opacity-100 focus-visible:opacity-100" onClick={() => actions.unlinkNote(link.id)}>
          <Unlink />
        </Button>
      </div>
    );
  };
  const link = (id: string) => void actions.linkNote(null, id).then(() => props.onOpenDoc(id));
  const linked = own.map((n) => n.noteId);

  return (
    <div className="flex min-h-0 flex-1 border-t">
      {/* 좁으면 목록과 문서를 번갈아 보여 준다. */}
      <div className={cn("flex w-60 shrink-0 flex-col gap-px overflow-y-auto border-r p-2 @max-xl/main:w-full @max-xl/main:border-r-0", props.noteId && selected && "@max-xl/main:hidden")}>
        <div className="flex h-7 shrink-0 items-center justify-between pr-1 pl-2 text-xs font-medium text-muted-foreground">
          프로젝트 문서
          <LinkNote exclude={linked} onPick={link}>
            {(open) => (
              <Button variant="ghost" size="icon-xs" aria-label="문서 추가" onClick={open}>
                <Plus />
              </Button>
            )}
          </LinkNote>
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
        <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", !props.noteId && "@max-xl/main:hidden")}>
          <Button data-back variant="ghost" size="sm" className="m-1 mb-0 hidden w-fit text-muted-foreground @max-xl/main:flex" onClick={() => props.onOpenDoc()}>
            <ChevronLeft /> 문서 목록
          </Button>
          <Suspense>
            <NotePane noteId={selected.noteId} />
          </Suspense>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-start gap-3 p-8 text-sm @max-xl/main:hidden">
          <p className="max-w-sm text-muted-foreground">기획서, 회의록, 참고 자료를 메모로 쓰고 이 프로젝트에 모아 두세요. 메모 화면에서도 같은 내용이 보입니다.</p>
          <LinkNote exclude={linked} onPick={link}>
            {(open) => (
              <Button size="sm" onClick={open}>
                <Plus /> 문서 추가
              </Button>
            )}
          </LinkNote>
        </div>
      )}
    </div>
  );
}
