import { useVirtualizer } from "@tanstack/react-virtual";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Note, NotesRepository, NoteSummary } from "@/data/notes";
import { cn } from "@/lib/utils";
import { NoteEditor } from "./NoteEditor";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function NotesPage({ repo, theme }: { repo: NotesRepository; theme: "light" | "dark" }) {
  const [notes, setNotes] = useState<NoteSummary[]>();
  const [open, setOpen] = useState<Note>();

  const reload = useCallback(() => repo.list().then(setNotes), [repo]);
  useEffect(() => void reload(), [reload]);

  // 안드로이드의 뒤로 가기로 편집기에서 목록으로 돌아온다.
  useEffect(() => {
    const onPop = () => setOpen(undefined);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (history.state?.note) history.back();
    };
  }, []);

  const show = useCallback((note: Note) => {
    if (history.state?.note) history.replaceState({ note: note.id }, "");
    else history.pushState({ note: note.id }, "");
    setOpen(note);
  }, []);

  const select = async (id: string) => {
    if (id === open?.id) return;
    const note = await repo.get(id);
    if (note) show(note);
  };

  const create = async () => {
    show(await repo.create());
    await reload();
  };

  const remove = async (id: string) => {
    await repo.remove(id);
    history.back();
    await reload();
  };

  const onSaved = useCallback((saved: NoteSummary) => {
    setNotes((prev) => prev && [saved, ...prev.filter((n) => n.id !== saved.id)]);
  }, []);

  return (
    <div className="flex min-h-0 flex-1">
      <section className={cn("flex w-full flex-col md:w-64 md:shrink-0 md:border-r", open && "hidden md:flex")}>
        <header className="flex h-12 shrink-0 items-center justify-between pr-2 pl-4">
          <h1 className="font-semibold">메모</h1>
          <Button variant="ghost" size="icon" aria-label="새 메모" onClick={create}>
            <Plus />
          </Button>
        </header>
        {notes?.length === 0 ? (
          <p className="px-4 py-2 text-sm text-muted-foreground">
            아직 메모가 없습니다. 위의 + 버튼으로 첫 메모를 만드세요.
          </p>
        ) : (
          <NoteList notes={notes ?? []} openId={open?.id} onSelect={select} />
        )}
      </section>
      <section className={cn("min-w-0 flex-1", !open && "hidden md:block")}>
        {open ? (
          <NoteEditor
            key={open.id}
            note={open}
            repo={repo}
            theme={theme}
            onSaved={onSaved}
            onBack={() => history.back()}
            onDelete={() => remove(open.id)}
          />
        ) : (
          <p className="p-6 text-sm text-muted-foreground">왼쪽에서 메모를 고르거나 새로 만드세요.</p>
        )}
      </section>
    </div>
  );
}

function NoteList(props: { notes: NoteSummary[]; openId?: string; onSelect: (id: string) => void }) {
  const { notes, openId, onSelect } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const rows = useVirtualizer({
    count: notes.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 56,
    getItemKey: (i) => notes[i].id,
    overscan: 8,
  });

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
      <ul className="relative" style={{ height: rows.getTotalSize() }}>
        {rows.getVirtualItems().map((row) => {
          const note = notes[row.index];
          return (
            <li
              key={row.key}
              className="absolute inset-x-0 top-0 px-2 py-0.5"
              style={{ height: row.size, transform: `translateY(${row.start}px)` }}
            >
              <button
                type="button"
                onClick={() => onSelect(note.id)}
                className={cn(
                  "flex size-full flex-col justify-center rounded-md px-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                  note.id === openId && "bg-accent",
                )}
              >
                <span className={cn("w-full truncate text-sm", !note.title && "text-muted-foreground")}>
                  {note.title || "제목 없음"}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">{dateFormat.format(note.updatedAt)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
