import { syntaxHighlighter } from "@blocknote/code-block";
import { insertOrUpdateBlockForSlashMenu, SideMenuExtension, SuggestionMenu } from "@blocknote/core/extensions";
import { ko } from "@blocknote/core/locales";
import "@blocknote/shadcn/style.css";
import {
  BlockColorsItem,
  DragHandleMenu,
  FormattingToolbar,
  FormattingToolbarController,
  getDefaultReactSlashMenuItems,
  RemoveBlockItem,
  SideMenu,
  SideMenuController,
  SuggestionMenuController,
  TableColumnHeaderItem,
  TableRowHeaderItem,
  useBlockNoteEditor,
  useComponentsContext,
  useCreateBlockNote,
  useEditorState,
  useExtensionState,
  type DefaultReactSuggestionItem,
  type SideMenuProps,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { FileImage, FilePlus2, FileText, Lightbulb, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useApp } from "@/app/context";
import { openNote } from "@/app/router";
import type { Note } from "@/data/notes";
import { hangulIncludes } from "@/lib/hangul";
import { openExternal } from "@/lib/openExternal";
import { TOUCH } from "@/lib/screen";
import { schema, type NotesBlock, type NotesEditor, type NotesPartialBlock } from "./blocks";
import { useTreeContext } from "./context";
import { NoteIcon } from "./NoteIcon";
import { noteTitle, recentPages } from "./tree";

type Item = DefaultReactSuggestionItem & { key?: string };
const matches = (item: Item, query: string) => [item.title, ...(item.aliases ?? [])].some((text) => hangulIncludes(text, query));

export function useNotesEditor(note: Note): NotesEditor {
  const { files } = useApp().repos;
  return useCreateBlockNote({
    schema,
    dictionary: { ...ko, placeholders: { ...ko.placeholders, default: "글을 쓰거나 ‘/’로 블록을 고르세요", callout: "내용" } },
    initialContent: parseBlocks(note.content),
    extensions: [syntaxHighlighter],
    tables: { splitCells: true, cellBackgroundColor: true, cellTextColor: true, headers: true },
    dropCursor: { width: 3, color: "var(--ring)" },
    links: { onClick: (event) => void openExternal((event.target as HTMLElement).closest("a")?.href ?? "") },
    resolveFileUrl: files.resolve,
    uploadFile: async (file) => {
      try {
        return await files.add(file);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "이미지를 저장하지 못했습니다.");
        throw error;
      }
    },
  });
}

function pickImage(onPick: (file: File) => void) {
  const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
  input.onchange = () => input.files?.[0] && onPick(input.files[0]);
  input.click();
}

export function parseBlocks(content: string): NotesPartialBlock[] | undefined {
  const blocks = JSON.parse(content) as NotesPartialBlock[];
  return blocks.length > 0 ? blocks : undefined;
}

export function Editor({ editor, noteId, onChange, flush }: { editor: NotesEditor; noteId: string; onChange: () => void; flush: () => void }) {
  const { repos, theme } = useApp();
  const tree = useTreeContext();
  const treeRef = useRef(tree);
  useEffect(() => {
    treeRef.current = tree;
  });

  const slashItems = useCallback(
    async (query: string) => {
      const items: Item[] = getDefaultReactSlashMenuItems(editor);
      const basic = items.findIndex((i) => i.key === "paragraph");
      const group = items[basic]?.group;
      items.splice(
        basic + 1,
        0,
        {
          title: "하위 페이지", subtext: "이 페이지 안에 새 페이지 만들기", aliases: ["page", "페이지", "subpage"], group,
          icon: <FilePlus2 size={18} />,
          onItemClick: async () => {
            const child = await repos.notes.create({ parentId: noteId });
            insertOrUpdateBlockForSlashMenu(editor, { type: "page", props: { pageId: child.id } });
            flush();
            openNote(child.id);
          },
        },
        {
          title: "페이지 링크", subtext: "다른 페이지로 가는 링크", aliases: ["link to page", "mention", "멘션", "언급"], group,
          icon: <FileText size={18} />,
          onItemClick: () => editor.getExtension(SuggestionMenu)?.openSuggestionMenu("@"),
        },
        {
          title: "콜아웃", subtext: "눈에 띄는 상자", aliases: ["callout", "강조", "알림", "상자"], group,
          icon: <Lightbulb size={18} />,
          onItemClick: () => void insertOrUpdateBlockForSlashMenu(editor, { type: "callout" }),
        },
      );
      const image = items.findIndex((i) => i.key === "image");
      items.splice(image + 1, 0, {
        title: "원본 이미지", subtext: "용량을 줄이지 않고 그대로 넣기", aliases: ["original", "원본", "image", "사진"], group: items[image]?.group,
        icon: <FileImage size={18} />,
        onItemClick: () =>
          pickImage((file) =>
            repos.files.add(file, { original: true }).then(
              (url) => void insertOrUpdateBlockForSlashMenu(editor, { type: "image", props: { url, name: file.name } }),
              (error: Error) => toast.error(error.message),
            ),
          ),
      });
      return items.filter((item) => matches(item, query));
    },
    [editor, noteId, repos, flush],
  );

  const linkItems = useCallback(
    async (query: string): Promise<Item[]> => {
      const tree = treeRef.current;
      if (!tree) return [];
      const insert = (pageId: string, title: string) => editor.insertInlineContent([{ type: "pageLink", props: { pageId, title } }, " "], { updateSelection: true });
      const items: Item[] = recentPages(tree)
        .filter((n) => n.id !== noteId && hangulIncludes(noteTitle(n), query))
        .slice(0, 8)
        .map((n) => ({
          title: noteTitle(n),
          subtext: tree.ancestors(n.id).map(noteTitle).join(" / ") || undefined,
          icon: <NoteIcon icon={n.icon} />,
          group: "페이지 링크",
          onItemClick: () => insert(n.id, noteTitle(n)),
        }));
      // 이메일 주소처럼 @를 그냥 쓰는 경우를 방해하지 않도록 띄어 쓰면 새 페이지 제안을 뺀다.
      if (query && !/\s$/.test(query)) {
        items.push({
          title: `“${query}” 하위 페이지 만들기`, group: "새 페이지", icon: <Plus size={16} />,
          onItemClick: async () => {
            const child = await repos.notes.create({ parentId: noteId, title: query });
            insert(child.id, query);
          },
        });
      }
      return items;
    },
    [editor, noteId, repos],
  );

  // 다시 그릴 때마다 컴포넌트가 바뀌면 열린 메뉴가 닫히므로 한 번만 만든다.
  const sideMenu = useMemo(() => {
    const Menu = () => <BlockMenu noteId={noteId} />;
    return (props: SideMenuProps) => <SideMenu {...props} dragHandleMenu={Menu} />;
  }, [noteId]);

  return (
    <BlockNoteView editor={editor} theme={theme} slashMenu={false} sideMenu={false} formattingToolbar={!TOUCH} onChange={onChange}>
      <SuggestionMenuController triggerCharacter="/" getItems={slashItems} shouldOpen={(tr) => !tr.selection.$from.parent.type.isInGroup("tableContent")} />
      <SuggestionMenuController triggerCharacter="@" getItems={linkItems} />
      {TOUCH ? <FormattingToolbarController formattingToolbar={SelectionToolbar} /> : <SideMenuController sideMenu={sideMenu} />}
    </BlockNoteView>
  );
}

/** 키보드가 올라와 있으면 BlockNote가 이 줄을 늘 키보드 위에 띄운다. 글자를 골랐을 때만 그려서, 평소에는 그 자리에 MobileToolbar가 보이게 한다. */
function SelectionToolbar() {
  const editor = useBlockNoteEditor();
  const empty = useEditorState({ editor, selector: ({ editor }) => editor.prosemirrorState.selection.empty });
  return empty ? null : <FormattingToolbar />;
}

/** 블록 왼쪽 손잡이를 눌렀을 때의 메뉴 */
function BlockMenu({ noteId }: { noteId: string }) {
  const { repos } = useApp();
  const editor = useBlockNoteEditor() as unknown as NotesEditor;
  const { Generic } = useComponentsContext()!;
  const blockId = useExtensionState(SideMenuExtension, { editor: editor as never, selector: (s) => s?.blockId });
  const block = blockId ? (editor.getBlock(blockId) as NotesBlock | undefined) : undefined;
  if (!block) return null;
  const Row = Generic.Menu.Item;

  const duplicate = () => {
    const strip = ({ id: _id, children, ...rest }: NotesBlock): NotesPartialBlock => ({ ...rest, children: children.map(strip) }) as NotesPartialBlock;
    editor.insertBlocks([strip(block)], block, "after");
  };
  const toPage = async () => {
    const title = (Array.isArray(block.content) ? block.content : []).map((c) => ("text" in c ? c.text : c.type === "pageLink" ? (c.props as { title: string }).title : "")).join("");
    const child = await repos.notes.create({ parentId: noteId, title, content: JSON.stringify(block.children) });
    editor.replaceBlocks([block], [{ type: "page", props: { pageId: child.id, title } }]);
  };

  return (
    <DragHandleMenu>
      <Row className="bn-menu-item" onClick={duplicate}>복제</Row>
      {Array.isArray(block.content) && <Row className="bn-menu-item" onClick={() => void toPage()}>하위 페이지로 바꾸기</Row>}
      <BlockColorsItem>색</BlockColorsItem>
      <TableRowHeaderItem>첫 행을 머리글로</TableRowHeaderItem>
      <TableColumnHeaderItem>첫 열을 머리글로</TableColumnHeaderItem>
      <RemoveBlockItem>삭제</RemoveBlockItem>
    </DragHandleMenu>
  );
}
