import type { PartialBlock } from "@blocknote/core";
import { ko } from "@blocknote/core/locales";
import "@blocknote/shadcn/style.css";
import {
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
  useCreateBlockNote,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { ArrowLeft, Bug, Trash2 } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Note, NotesRepository, NoteSummary } from "@/data/notes";
import { hangulIncludes } from "@/lib/hangul";
import { InputLog } from "./InputLog";
import { useAutosave, type SaveState } from "./useAutosave";

// 이미지, 동영상 등은 서버 저장을 만드는 단계에서 켠다.
const HIDDEN_ITEMS = new Set(["image", "video", "audio", "file"]);
const SAVE_LABEL: Record<SaveState, string> = { saved: "저장됨", pending: "저장 중", error: "저장 실패" };

function parseBlocks(content: string): PartialBlock[] | undefined {
  const blocks = JSON.parse(content) as PartialBlock[];
  return blocks.length > 0 ? blocks : undefined;
}

export function NoteEditor(props: {
  note: Note;
  repo: NotesRepository;
  theme: "light" | "dark";
  onSaved: (note: NoteSummary) => void;
  onBack: () => void;
  onDelete: () => void;
}) {
  const { note, repo, theme, onSaved, onBack, onDelete } = props;
  const [title, setTitle] = useState(note.title);
  const titleRef = useRef(note.title);
  const [logging, setLogging] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const editor = useCreateBlockNote({ dictionary: ko, initialContent: parseBlocks(note.content) });

  const { state, touch } = useAutosave(async () => {
    onSaved(await repo.save(note.id, titleRef.current, JSON.stringify(editor.document)));
  });

  const slashItems = useCallback(
    async (query: string) =>
      getDefaultReactSlashMenuItems(editor).filter(
        (item) =>
          !HIDDEN_ITEMS.has((item as { key?: string }).key ?? "") &&
          [item.title, ...(item.aliases ?? [])].some((text) => hangulIncludes(text, query)),
      ),
    [editor],
  );

  return (
    <div ref={root} className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-1 px-2">
        <Button variant="ghost" size="icon" aria-label="목록으로" className="md:hidden" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <span role="status" className={state === "error" ? "px-2 text-xs text-destructive" : "px-2 text-xs text-muted-foreground"}>
          {SAVE_LABEL[state]}
        </span>
        <span className="flex-1" />
        <Button
          variant={logging ? "secondary" : "ghost"}
          size="sm"
          className="font-normal text-muted-foreground"
          aria-pressed={logging}
          onClick={() => setLogging((v) => !v)}
        >
          <Bug /> 입력 기록
        </Button>
        {confirming ? (
          <>
            <Button variant="destructive" size="sm" onClick={onDelete}>
              삭제
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              취소
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="icon" aria-label="메모 삭제" onClick={() => setConfirming(true)}>
            <Trash2 />
          </Button>
        )}
      </header>

      <div className="note-editor min-h-0 flex-1 overflow-y-auto pb-24">
        <div className="mx-auto max-w-3xl">
          <input
            value={title}
            placeholder="제목 없음"
            aria-label="제목"
            enterKeyHint="next"
            onChange={(e) => {
              setTitle(e.target.value);
              titleRef.current = e.target.value;
              touch();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                editor.focus();
              }
            }}
            className="w-full bg-transparent px-5 pt-4 pb-3 text-2xl font-bold outline-none placeholder:text-muted-foreground/50 md:px-[3.375rem] md:text-3xl"
          />
          <BlockNoteView editor={editor} theme={theme} slashMenu={false} onChange={touch}>
            <SuggestionMenuController
              triggerCharacter="/"
              getItems={slashItems}
              shouldOpen={(tr) => !tr.selection.$from.parent.type.isInGroup("tableContent")}
            />
          </BlockNoteView>
        </div>
      </div>

      {logging && <InputLog target={root} readDocument={() => editor.document} />}
    </div>
  );
}
