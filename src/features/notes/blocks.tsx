import { BlockNoteSchema, createCodeBlockSpec, defaultBlockSpecs, defaultInlineContentSpecs } from "@blocknote/core";
import { codeBlockOptions } from "@blocknote/code-block";
import { createReactBlockSpec, createReactInlineContentSpec } from "@blocknote/react";
import { FileText } from "lucide-react";
import { openNote } from "@/app/router";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TAG_COLORS, TAG_LABEL, tagSolid, tagStyle, type TagColor } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { useTreeContext } from "./context";
import { EmojiPicker } from "./EmojiPicker";
import { NoteIcon } from "./NoteIcon";
import { noteTitle } from "./tree";

/** 저장해 둔 제목보다 지금 제목을 먼저 쓴다. 내보내기처럼 트리가 없을 때만 저장해 둔 제목이 나온다. */
function usePage(pageId: string, savedTitle: string) {
  const tree = useTreeContext();
  const note = tree?.byId.get(pageId);
  // 잠긴 메모의 제목은 링크에 남아 있어도 보이지 않게 한다.
  if (tree?.isHidden(pageId)) return { icon: "🔒", title: "잠긴 메모", gone: false };
  return {
    icon: note?.icon ?? "",
    title: note ? noteTitle(note) : savedTitle || "제목 없음",
    gone: tree !== undefined && (!note || tree.isTrashed(pageId)),
  };
}

/** 하위 페이지. 누르면 그 페이지로 들어간다. */
const createPageBlock = createReactBlockSpec(
  { type: "page", propSchema: { pageId: { default: "" }, title: { default: "" } }, content: "none" },
  {
    render: function PageBlock({ block }) {
      const { icon, title, gone } = usePage(block.props.pageId, block.props.title);
      return (
        <button
          type="button"
          onClick={() => openNote(block.props.pageId)}
          className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <NoteIcon icon={icon} className="size-5 text-lg" />
          <span className={cn("truncate font-medium underline decoration-border underline-offset-4", gone && "text-muted-foreground line-through")}>{title}</span>
          {gone && <span className="shrink-0 text-xs text-muted-foreground">지워졌거나 이 공간에 없음</span>}
        </button>
      );
    },
    toExternalHTML: ({ block }) => <p>{block.props.title || "제목 없음"}</p>,
  },
);

/** 색 배경의 강조 상자 */
const createCalloutBlock = createReactBlockSpec(
  {
    type: "callout",
    propSchema: { icon: { default: "💡" }, color: { default: "gray", values: TAG_COLORS } },
    content: "inline",
  },
  {
    render: ({ block, editor, contentRef }) => (
      <div className="flex w-full gap-2.5 rounded-lg p-3.5" style={{ backgroundColor: tagStyle(block.props.color as TagColor).backgroundColor }}>
        <div contentEditable={false} className="flex shrink-0 flex-col items-center gap-1 select-none">
          <EmojiPicker onPick={(icon) => editor.updateBlock(block, { props: { icon } })}>
            <button type="button" aria-label="아이콘 바꾸기" className="grid size-6 place-items-center rounded text-lg leading-none outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring">
              {block.props.icon}
            </button>
          </EmojiPicker>
        </div>
        <div ref={contentRef} className="min-w-0 flex-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" contentEditable={false} aria-label="배경색" className="callout-color size-4 shrink-0 self-start rounded-full border-2 border-background outline-none focus-visible:ring-2 focus-visible:ring-ring" style={{ backgroundColor: tagSolid(block.props.color as TagColor) }} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {TAG_COLORS.map((color) => (
              <DropdownMenuItem key={color} onSelect={() => editor.updateBlock(block, { props: { color } })}>
                <span className="size-3.5 rounded-full" style={{ backgroundColor: tagSolid(color) }} /> {TAG_LABEL[color]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    ),
    toExternalHTML: ({ block, contentRef }) => (
      <blockquote>
        <span>{block.props.icon} </span>
        <span ref={contentRef} />
      </blockquote>
    ),
  },
);

/** 글 사이에 넣는 페이지 링크 (@) */
const pageLink = createReactInlineContentSpec(
  { type: "pageLink", propSchema: { pageId: { default: "" }, title: { default: "" } }, content: "none" },
  {
    render: function PageLink({ inlineContent: { props } }) {
      const { icon, title, gone } = usePage(props.pageId, props.title);
      return (
        <button type="button" onClick={() => openNote(props.pageId)} className={cn("inline-flex max-w-full items-center gap-1 rounded px-0.5 align-bottom font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", gone && "text-muted-foreground line-through")}>
          {icon ? <NoteIcon icon={icon} /> : <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
          <span className="truncate underline decoration-border underline-offset-4">{title}</span>
        </button>
      );
    },
    toExternalHTML: ({ inlineContent }) => <span>{inlineContent.props.title || "제목 없음"}</span>,
  },
);

// 동영상과 일반 파일은 서버 저장이 생긴 뒤에 켠다.
const { audio: _audio, video: _video, file: _file, ...blockSpecs } = defaultBlockSpecs;

export const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...blockSpecs,
    codeBlock: createCodeBlockSpec(codeBlockOptions),
    page: createPageBlock(),
    callout: createCalloutBlock(),
  },
  inlineContentSpecs: { ...defaultInlineContentSpecs, pageLink },
});

export type NotesEditor = typeof schema.BlockNoteEditor;
export type NotesPartialBlock = typeof schema.PartialBlock;
export type NotesBlock = typeof schema.Block;
