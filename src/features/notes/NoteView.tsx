import { Bug, ClipboardCopy, History, ImageIcon, MoreHorizontal, MoveHorizontal, RotateCcw, SmilePlus, Star } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { hrefFor, openNote } from "@/app/router";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Hint } from "@/components/ui/tooltip";
import type { Note, NoteSummary } from "@/data/notes";
import { extractText } from "@/data/noteText";
import { formatWhen } from "@/lib/formatWhen";
import { cn } from "@/lib/utils";
import { useTreeContext } from "./context";
import { Cover, CoverPicker } from "./Cover";
import { Editor, useNotesEditor } from "./Editor";
import { EmojiPicker } from "./EmojiPicker";
import { HistoryDialog } from "./HistoryDialog";
import { InputLog } from "./InputLog";
import { NoteIcon } from "./NoteIcon";
import { Outline } from "./Outline";
import { noteTitle } from "./tree";
import { useAutosave, type SaveState } from "./useAutosave";
import { useNoteActions } from "./useNoteActions";

const SAVE_LABEL: Record<SaveState, string> = { saved: "저장됨", pending: "저장 중", error: "저장 실패" };
const SNAPSHOT_EVERY = 10 * 60 * 1000;

export function NoteView({ note, autoFocus, embedded, onReload }: { note: Note; autoFocus: boolean; /** 다른 화면 안에 넣었을 때. 사이드바 단추를 뺀다. */ embedded: boolean; onReload: () => Promise<void> }) {
  const { notes } = useRepos();
  const tree = useTreeContext();
  const { actionsFor } = useNoteActions();
  const info: NoteSummary = tree?.byId.get(note.id) ?? note;
  const trashed = tree?.isTrashed(note.id) ?? false;

  const [title, setTitle] = useState(note.title);
  const titleRef = useRef(note.title);
  const titleInput = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [logging, setLogging] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [stats, setStats] = useState("");
  const editor = useNotesEditor(note);

  const lastSnapshot = useRef(0);
  const { state, touch, flush } = useAutosave(async () => {
    // 첫 await 전에 지금 내용을 읽어 둔다.
    const [nextTitle, content] = [titleRef.current, JSON.stringify(editor.document)];
    if (Date.now() - lastSnapshot.current > SNAPSHOT_EVERY) {
      await notes.snapshot(note.id, "auto");
      lastSnapshot.current = Date.now();
    }
    await notes.save(note.id, nextTitle, content);
  });

  useEffect(() => {
    if (autoFocus || !note.title) titleInput.current?.focus();
    // 처음 열 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const restore = useCallback(
    async (version: { title: string; content: string }) => {
      await flush();
      await notes.snapshot(note.id, "restore");
      await notes.save(note.id, version.title, version.content);
      await onReload();
      toast("이전 버전으로 되돌렸습니다. 되돌리기 전 내용도 이전 버전에 남아 있습니다.");
    },
    [flush, notes, note.id, onReload],
  );

  const showStats = () => {
    const text = extractText(JSON.stringify(editor.document));
    setStats(`${text.replace(/\s/g, "").length.toLocaleString()}자 (공백 제외) · ${text ? text.split(/\s+/).length.toLocaleString() : 0}단어`);
  };
  const copyMarkdown = async () => {
    await navigator.clipboard.writeText(`# ${noteTitle({ title: titleRef.current })}\n\n${editor.blocksToMarkdownLossy()}`);
    toast("Markdown으로 복사했습니다.");
  };

  const ancestors = tree?.ancestors(note.id) ?? [];
  const width = info.fullWidth ? "max-w-none md:px-10" : "max-w-[46rem]";

  return (
    <div ref={root} className="@container flex min-h-0 flex-1 flex-col">
      <PageHeader
        sidebarButton={!embedded}
        actions={
          <>
            <span role="status" className={cn("px-2 text-xs", state === "error" ? "text-destructive" : "text-muted-foreground")}>
              {SAVE_LABEL[state]}
            </span>
            <Hint label={info.favoriteKey === null ? "즐겨찾기에 추가" : "즐겨찾기에서 빼기"}>
              <Button variant="ghost" size="icon-sm" aria-label="즐겨찾기" aria-pressed={info.favoriteKey !== null} onClick={() => void notes.setFavorite(note.id, info.favoriteKey === null)}>
                <Star className={info.favoriteKey === null ? "text-muted-foreground" : "fill-amber-400 text-amber-400"} />
              </Button>
            </Hint>
            <DropdownMenu onOpenChange={(open) => open && showStats()}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="페이지 메뉴" className="text-muted-foreground">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuCheckboxItem checked={info.fullWidth} onCheckedChange={(fullWidth) => void notes.update(note.id, { fullWidth })}>
                  <MoveHorizontal /> 전체 폭
                </DropdownMenuCheckboxItem>
                <DropdownMenuItem onSelect={() => setHistoryOpen(true)}>
                  <History /> 이전 버전
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void copyMarkdown()}>
                  <ClipboardCopy /> Markdown으로 복사
                </DropdownMenuItem>
                <DropdownMenuCheckboxItem checked={logging} onCheckedChange={setLogging}>
                  <Bug /> 한글 입력 기록
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                {actionsFor(info)
                  .filter((a) => a.id !== "favorite")
                  .map((a) => (
                    <Fragment key={a.id}>
                      {a.separated && <DropdownMenuSeparator />}
                      <DropdownMenuItem variant={a.destructive ? "destructive" : "default"} onSelect={a.run}>
                        <a.icon /> {a.label}
                      </DropdownMenuItem>
                    </Fragment>
                  ))}
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="font-normal leading-5">
                  {stats}
                  <br />
                  고친 시각 {formatWhen(info.editedAt)}
                </DropdownMenuLabel>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      >
        <nav aria-label="경로" className="flex min-w-0 items-center text-sm text-muted-foreground">
          {(ancestors.length > 3 ? [ancestors[0], undefined, ...ancestors.slice(-2)] : ancestors).map((a, i) => (
            <Fragment key={a?.id ?? i}>
              {a ? (
                <a href={hrefFor("notes", a.id)} className="flex min-w-0 cursor-default items-center gap-1.5 rounded px-1.5 py-0.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                  <NoteIcon icon={a.icon} />
                  <span className="max-w-40 truncate">{noteTitle(a)}</span>
                </a>
              ) : (
                <span className="px-1">…</span>
              )}
              <span aria-hidden className="text-border">/</span>
            </Fragment>
          ))}
          <span className="flex min-w-0 items-center gap-1.5 px-1.5 text-foreground">
            <NoteIcon icon={info.icon} />
            <span className="truncate">{noteTitle({ title })}</span>
          </span>
        </nav>
      </PageHeader>

      {trashed && (
        <div className="flex shrink-0 items-center justify-center gap-3 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {info.trashedAt === null ? "상위 페이지가 휴지통에 있습니다." : "이 페이지는 휴지통에 있습니다."}
          {info.trashedAt !== null && (
            <Button variant="outline" size="xs" className="text-foreground" onClick={() => void notes.restore(note.id)}>
              <RotateCcw /> 되살리기
            </Button>
          )}
        </div>
      )}

      <div className="note-editor min-h-0 flex-1 overflow-y-auto">
        <Cover cover={info.cover} />
        <div className="flex">
          <div className="hidden w-52 shrink @5xl:block" />
          <div className={cn("group/page mx-auto min-w-0 flex-1 pb-[30vh]", width)}>
            <div className={cn("flex items-end gap-2 px-5 pb-1 md:px-[3.375rem]", !info.cover ? "pt-8" : !info.icon && "pt-2")}>
              {info.icon && (
                <EmojiPicker onPick={(icon) => void notes.update(note.id, { icon })} onClear={() => void notes.update(note.id, { icon: "" })}>
                  <button type="button" aria-label="아이콘 바꾸기" className={cn("relative -ml-1.5 grid size-18 place-items-center rounded-lg text-6xl leading-none outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", info.cover && "-mt-9")}>
                    {info.icon}
                  </button>
                </EmojiPicker>
              )}
              <div className={"flex h-7 items-center gap-1 opacity-0 transition-opacity group-hover/page:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100"}>
                {!info.icon && (
                  <EmojiPicker onPick={(icon) => void notes.update(note.id, { icon })}>
                    <Button variant="ghost" size="xs" className="font-normal text-muted-foreground">
                      <SmilePlus /> 아이콘 추가
                    </Button>
                  </EmojiPicker>
                )}
                <CoverPicker cover={info.cover} onChange={(cover) => void notes.update(note.id, { cover })}>
                  <Button variant="ghost" size="xs" className="font-normal text-muted-foreground">
                    <ImageIcon /> {info.cover ? "커버 바꾸기" : "커버 추가"}
                  </Button>
                </CoverPicker>
              </div>
            </div>
            <textarea
              ref={titleInput}
              value={title}
              rows={1}
              placeholder="제목 없음"
              aria-label="제목"
              enterKeyHint="next"
              onChange={(e) => {
                const next = e.target.value.replace(/\n/g, " ");
                setTitle(next);
                titleRef.current = next;
                touch();
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Enter" || (e.key === "ArrowDown" && e.currentTarget.selectionEnd === title.length)) {
                  e.preventDefault();
                  editor.setTextCursorPosition(editor.document[0], "start");
                  editor.focus();
                }
              }}
              className="field-sizing-content block w-full resize-none bg-transparent px-5 pt-1 pb-3 text-3xl leading-tight font-bold outline-none placeholder:text-muted-foreground/40 md:px-[3.375rem] md:text-[2.125rem]"
            />
            <Editor editor={editor} noteId={note.id} onChange={touch} flush={flush} />
            <Related noteId={note.id} editor={editor} />
          </div>
          <div className="hidden w-52 shrink-0 pt-24 pr-4 @5xl:block">
            <Outline editor={editor} />
          </div>
        </div>
      </div>

      {logging && <InputLog target={root} readDocument={() => editor.document} />}
      <HistoryDialog noteId={note.id} open={historyOpen} onOpenChange={setHistoryOpen} onRestore={restore} />
    </div>
  );
}

/** 본문에 블록으로 넣지 않은 하위 페이지와, 이 페이지를 언급한 페이지 */
function Related({ noteId, editor }: { noteId: string; editor: ReturnType<typeof useNotesEditor> }) {
  const { notes } = useRepos();
  const tree = useTreeContext();
  const [backlinks, setBacklinks] = useState<NoteSummary[]>([]);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let live = true;
    void notes.backlinks(noteId).then((list) => live && setBacklinks(list));
    const ids = new Set<string>();
    editor.forEachBlock((b) => {
      if (b.type === "page") ids.add(b.props.pageId);
      return true;
    });
    setShown(ids);
    return () => void (live = false);
    // tree는 저장할 때마다 바뀌므로 저장 뒤에 다시 모은다.
  }, [tree, notes, noteId, editor]);

  const children = (tree?.children.get(noteId) ?? []).filter((n) => !shown.has(n.id));
  return (
    <div className="space-y-6 px-5 pt-8 md:px-[3.375rem]">
      <PageLinks title="하위 페이지" notes={children} />
      <PageLinks title="이 페이지를 언급한 페이지" notes={backlinks} />
    </div>
  );
}

function PageLinks({ title, notes }: { title: string; notes: NoteSummary[] }) {
  if (notes.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-1 border-t pt-3 text-xs font-medium text-muted-foreground">{title}</h2>
      {notes.map((n) => (
        <button key={n.id} type="button" onClick={() => openNote(n.id)} className="flex h-8 w-full items-center gap-2 rounded-md px-1 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
          <NoteIcon icon={n.icon} />
          <span className="truncate">{noteTitle(n)}</span>
        </button>
      ))}
    </section>
  );
}
