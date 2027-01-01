import { SuggestionMenu } from "@blocknote/core/extensions";
import { ArrowDown, ArrowUp, Bold, Heading2, IndentDecrease, IndentIncrease, List, ListChecks, Plus, Trash2, Undo2, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { TOUCH } from "@/lib/screen";
import type { NotesEditor, NotesPartialBlock } from "./blocks";

const turnInto = (editor: NotesEditor, next: NotesPartialBlock) => {
  const { block } = editor.getTextCursorPosition();
  // 표처럼 글이 아닌 블록은 바꾸면 내용이 사라진다.
  if (!Array.isArray(block.content)) return;
  editor.updateBlock(block, block.type === next.type ? { type: "paragraph" } : next);
};

const COMMANDS: [string, LucideIcon, (editor: NotesEditor) => void][] = [
  ["블록 넣기", Plus, (e) => e.getExtension(SuggestionMenu)?.openSuggestionMenu("/")],
  ["할 일", ListChecks, (e) => turnInto(e, { type: "checkListItem" })],
  ["목록", List, (e) => turnInto(e, { type: "bulletListItem" })],
  ["소제목", Heading2, (e) => turnInto(e, { type: "heading", props: { level: 2 } })],
  ["굵게", Bold, (e) => e.toggleStyles({ bold: true })],
  ["들여쓰기", IndentIncrease, (e) => e.canNestBlock() && e.nestBlock()],
  ["내어쓰기", IndentDecrease, (e) => e.canUnnestBlock() && e.unnestBlock()],
  ["위로 옮기기", ArrowUp, (e) => e.moveBlocksUp()],
  ["아래로 옮기기", ArrowDown, (e) => e.moveBlocksDown()],
  ["되돌리기", Undo2, (e) => e.undo()],
  ["블록 지우기", Trash2, (e) => e.removeBlocks([e.getTextCursorPosition().block])],
];

/** 손가락으로 쓸 때 키보드 바로 위에 붙는 줄. 마우스로 쓰는 블록 손잡이와 단축키를 대신한다. */
export function MobileToolbar({ editor }: { editor: NotesEditor }) {
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const follow = () => setFocused(TOUCH && !!document.activeElement?.closest(".note-editor .bn-editor"));
    document.addEventListener("focusin", follow);
    document.addEventListener("focusout", follow);
    return () => {
      document.removeEventListener("focusin", follow);
      document.removeEventListener("focusout", follow);
    };
  }, []);
  if (!focused) return null;

  const run = (command: (editor: NotesEditor) => void) => {
    // 조합 중인 글자를 먼저 끝낸다. 그대로 블록을 바꾸면 글자가 겹치거나 사라진다.
    if (editor.prosemirrorView.composing) editor.prosemirrorView.dom.blur();
    editor.focus();
    command(editor);
  };
  return (
    <div role="toolbar" aria-label="편집 도구" className="flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto border-t bg-background px-1.5 [scrollbar-width:none]">
      {COMMANDS.map(([label, Icon, command]) => (
        // 누르는 순간 편집기가 초점을 잃으면 키보드가 내려간다.
        <Button key={label} variant="ghost" size="icon" aria-label={label} className="text-muted-foreground" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => run(command)}>
          <Icon className="size-5" />
        </Button>
      ))}
    </div>
  );
}
