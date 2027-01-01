import { Bug, ClipboardCopy, History, ImageIcon, MoreHorizontal, MoveHorizontal, SmilePlus, Star } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Hint } from "@/components/ui/tooltip";
import type { Note, NoteSummary } from "@/data/notes";
import { extractText } from "@/data/noteText";
import { formatWhen } from "@/lib/formatWhen";
import { cn } from "@/lib/utils";
import { Breadcrumbs } from "./Breadcrumbs";
import { useTreeContext } from "./context";
import { Cover, CoverPicker } from "./Cover";
import { Editor, useNotesEditor } from "./Editor";
import { EmojiPicker } from "./EmojiPicker";
import { HistoryDialog } from "./HistoryDialog";
import { InputLog } from "./InputLog";
import { NoteMenuItems } from "./NoteMenu";
import { MobileToolbar } from "./MobileToolbar";
import { Outline } from "./Outline";
import { Related } from "./Related";
import { TrashBanner } from "./TrashBanner";
import { noteTitle } from "./tree";
import { useAutosave, type SaveState } from "./useAutosave";
import { useNoteActions } from "./useNoteActions";

const SAVE_LABEL: Record<SaveState, string> = { saved: "저장됨", pending: "저장 중", error: "저장 실패" };
const SNAPSHOT_EVERY = 10 * 60 * 1000;

export function NoteView({ note, autoFocus, embedded, onReload }: { note: Note; autoFocus: boolean; /** 다른 화면 안에 넣었을 때. 사이드바 단추를 뺀다. */ embedded: boolean; onReload: () => Promise<void> }) {
  const { notes, sync } = useRepos();
  const tree = useTreeContext();
  const { actionsFor } = useNoteActions();
  const info: NoteSummary = tree?.byId.get(note.id) ?? note;

  const [title, setTitle] = useState(note.title);
  const titleRef = useRef(note.title);
  const titleInput = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [logging, setLogging] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [stats, setStats] = useState("");
  const editor = useNotesEditor(note);

  /** 저장소와 같다고 아는 내용 */
  const shown = useRef({ title: note.title, content: note.content });
  const lastSnapshot = useRef(0);
  const { state, touch, flush, isPending } = useAutosave(async () => {
    // 첫 await 전에 지금 내용을 읽어 둔다.
    const [nextTitle, content] = [titleRef.current, JSON.stringify(editor.document)];
    if (Date.now() - lastSnapshot.current > SNAPSHOT_EVERY) {
      await notes.snapshot(note.id, "auto");
      lastSnapshot.current = Date.now();
    }
    await notes.save(note.id, nextTitle, content);
    shown.current = { title: nextTitle, content };
  });

  useEffect(() => {
    if (autoFocus || !note.title) titleInput.current?.focus();
    // 처음 열 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 열어 둔 메모를 다른 기기에서 고쳤을 때. 여기서 쓰던 중이면 쓰던 것을 지키고, 받은 내용은 이전 버전으로 남긴다.
  useEffect(
    () => sync.onRemoteChange(async (changes) => {
      if (!changes.get("notes")?.has(note.id)) return;
      if (isPending()) {
        await notes.snapshot(note.id, "conflict");
        return;
      }
      const latest = await notes.get(note.id);
      // 아이콘이나 위치만 바뀌었으면 편집기를 다시 열지 않는다.
      if (latest && !isPending() && (latest.title !== shown.current.title || latest.content !== shown.current.content)) await onReload();
    }),
    [sync, notes, note.id, isPending, onReload],
  );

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

  const width = info.fullWidth ? "max-w-none md:px-10" : "max-w-[46rem]";

  return (
    <div ref={root} className="@container flex min-h-0 flex-1 flex-col">
      <PageHeader
        sidebarButton={!embedded}
        actions={
          <>
            <span role="status" className={cn("px-2 text-xs whitespace-nowrap", state === "error" ? "text-destructive" : "text-muted-foreground")}>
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
                <NoteMenuItems actions={actionsFor(info).filter((a) => a.id !== "favorite")} />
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
        <Breadcrumbs tree={tree} note={{ ...info, title }} />
      </PageHeader>

      <TrashBanner tree={tree} note={info} />

      <div className="note-editor min-h-0 flex-1 animate-page overflow-y-auto">
        <Cover cover={info.cover} />
        <div className="flex">
          <div className="hidden w-52 shrink @5xl:block" />
          <div className={cn("group/page mx-auto min-w-0 flex-1 pb-[30vh]", width)}>
            <div className={cn("flex items-end gap-2 px-(--note-pad) pb-1", !info.cover ? "pt-8" : !info.icon && "pt-2")}>
              {info.icon && (
                <EmojiPicker onPick={(icon) => void notes.update(note.id, { icon })} onClear={() => void notes.update(note.id, { icon: "" })}>
                  <button type="button" aria-label="아이콘 바꾸기" className={cn("relative -ml-1.5 grid size-18 place-items-center rounded-lg text-6xl leading-none outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", info.cover && "-mt-9")}>
                    {info.icon}
                  </button>
                </EmojiPicker>
              )}
              <div className={"flex h-7 items-center gap-1 opacity-0 transition-opacity group-hover/page:opacity-100 touch:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100"}>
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
              className="field-sizing-content block w-full resize-none bg-transparent px-(--note-pad) pt-1 pb-3 text-3xl leading-tight font-bold outline-none placeholder:text-muted-foreground/40 md:text-[2.125rem]"
            />
            <Editor editor={editor} noteId={note.id} onChange={touch} flush={flush} />
            <Related noteId={note.id} editor={editor} showProjects={!embedded} />
          </div>
          <div className="hidden w-52 shrink-0 pt-24 pr-4 @5xl:block">
            <Outline editor={editor} />
          </div>
        </div>
      </div>

      <MobileToolbar editor={editor} />
      {logging && <InputLog target={root} readDocument={() => editor.document} />}
      <HistoryDialog noteId={note.id} open={historyOpen} onOpenChange={setHistoryOpen} onRestore={restore} />
    </div>
  );
}
