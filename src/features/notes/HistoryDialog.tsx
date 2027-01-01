import { BlockNoteView } from "@blocknote/shadcn";
import { useCreateBlockNote } from "@blocknote/react";
import { useEffect, useState } from "react";
import { useApp } from "@/app/context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { NoteVersion } from "@/data/notes";
import { formatWhen } from "@/lib/formatWhen";
import { cn } from "@/lib/utils";
import { schema } from "./blocks";
import { parseBlocks } from "./Editor";

const REASON: Record<NoteVersion["reason"], string> = { auto: "자동 저장", restore: "되돌리기 전", conflict: "동기화에서 밀린 내용" };

export function HistoryDialog({ noteId, open, onOpenChange, onRestore }: { noteId: string; open: boolean; onOpenChange: (open: boolean) => void; onRestore: (version: { title: string; content: string }) => Promise<void> }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(44rem,calc(100dvh-4rem))] max-w-4xl flex-col gap-0 md:flex-row overflow-hidden p-0">
        <History noteId={noteId} onRestore={(v) => onRestore(v).then(() => onOpenChange(false))} />
      </DialogContent>
    </Dialog>
  );
}

function History({ noteId, onRestore }: { noteId: string; onRestore: (version: { title: string; content: string }) => Promise<void> }) {
  const { notes } = useApp().repos;
  const [versions, setVersions] = useState<NoteVersion[]>();
  const [selected, setSelected] = useState<string>();
  const [content, setContent] = useState<{ id: string; title: string; content: string }>();

  useEffect(() => {
    void notes.versions(noteId).then((list) => {
      setVersions(list);
      setSelected(list[0]?.id);
    });
  }, [notes, noteId]);
  useEffect(() => {
    if (!selected) return;
    let live = true;
    void notes.versionContent(selected).then((v) => live && v && setContent({ id: selected, ...v }));
    return () => void (live = false);
  }, [notes, selected]);

  return (
    <>
      <aside className="flex w-60 shrink-0 flex-col border-r max-md:h-52 max-md:w-full max-md:border-r-0 max-md:border-b bg-sidebar">
        <div className="px-4 pt-4 pb-2">
          <DialogTitle>이전 버전</DialogTitle>
          <DialogDescription className="mt-1 text-xs">고치는 동안 10분마다 남깁니다.</DialogDescription>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {versions?.map((v) => (
            <li key={v.id}>
              <button type="button" aria-current={v.id === selected || undefined} onClick={() => setSelected(v.id)} className={cn("flex w-full flex-col rounded-md px-2 py-1.5 text-left outline-none hover:bg-sidebar-accent/70 focus-visible:ring-2 focus-visible:ring-ring", v.id === selected && "bg-sidebar-accent")}>
                <span className="text-sm">{formatWhen(v.createdAt)}</span>
                <span className="text-xs text-muted-foreground">{REASON[v.reason]}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        {versions?.length === 0 ? (
          <p className="m-auto px-8 text-center text-sm text-muted-foreground">아직 이전 버전이 없습니다. 내용을 고치면 고치기 전 상태가 여기에 남습니다.</p>
        ) : (
          content && (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto pt-10 pb-8 max-md:pt-5">
                <h2 className="px-10 max-md:px-5 pb-3 text-2xl font-bold">{content.title || "제목 없음"}</h2>
                <Preview key={content.id} content={content.content} />
              </div>
              <footer className="flex shrink-0 justify-end border-t p-3">
                <Button size="sm" onClick={() => void onRestore(content)}>
                  이 버전으로 되돌리기
                </Button>
              </footer>
            </>
          )
        )}
      </section>
    </>
  );
}

function Preview({ content }: { content: string }) {
  const { theme, repos } = useApp();
  const editor = useCreateBlockNote({ schema, initialContent: parseBlocks(content), resolveFileUrl: repos.files.resolve });
  return (
    <div className="note-editor note-preview">
      <BlockNoteView editor={editor} theme={theme} editable={false} sideMenu={false} />
    </div>
  );
}
