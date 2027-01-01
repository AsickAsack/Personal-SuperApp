import { FolderRoot, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { hangulIncludes } from "@/lib/hangul";
import { NoteIcon } from "./NoteIcon";
import { noteTitle } from "./tree";
import { useNoteTree } from "./useNotes";

const LIMIT = 50;

/** 페이지 하나를 고르는 창. 페이지 옮기기와 프로젝트의 메모 연결에 쓴다. */
export function NotePicker(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** null은 최상위. allowRoot일 때만 나온다. */
  onPick: (id: string | null) => void;
  allowRoot?: boolean;
  /** 찾는 제목으로 새 페이지 만들기 */
  onCreate?: (title: string) => void;
  /** 목록에서 뺄 페이지 */
  exclude?: (id: string) => boolean;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent showCloseButton={false} className="top-[18%] translate-y-0 gap-0 p-0">
        <DialogTitle className="sr-only">{props.title}</DialogTitle>
        <DialogDescription className="sr-only">페이지 제목으로 찾아 고르세요.</DialogDescription>
        <PickerBody {...props} />
      </DialogContent>
    </Dialog>
  );
}

function PickerBody({ title, onPick, onOpenChange, allowRoot, onCreate, exclude }: Parameters<typeof NotePicker>[0]) {
  const tree = useNoteTree();
  const [query, setQuery] = useState("");
  const notes = useMemo(() => {
    if (!tree) return [];
    return [...tree.byId.values()]
      .filter((n) => !tree.isTrashed(n.id) && !exclude?.(n.id) && hangulIncludes(noteTitle(n), query))
      .sort((a, b) => b.editedAt - a.editedAt)
      .slice(0, LIMIT);
  }, [tree, query, exclude]);
  const pick = (run: () => void) => () => {
    onOpenChange(false);
    run();
  };

  return (
    <Command shouldFilter={false} label={title}>
      <CommandInput value={query} onValueChange={setQuery} placeholder={title} />
      <CommandList className="p-1.5">
        {allowRoot && !query && (
          <CommandItem value="root" onSelect={pick(() => onPick(null))}>
            <FolderRoot /> 최상위
          </CommandItem>
        )}
        {notes.map((n) => (
          <CommandItem key={n.id} value={n.id} onSelect={pick(() => onPick(n.id))}>
            <NoteIcon icon={n.icon} />
            <span className="truncate">{noteTitle(n)}</span>
            <span className="ml-auto max-w-[45%] shrink-0 truncate pl-3 text-xs text-muted-foreground">
              {tree!.ancestors(n.id).map(noteTitle).join(" / ")}
            </span>
          </CommandItem>
        ))}
        {onCreate && query.trim() && (
          <CommandItem value="create" onSelect={pick(() => onCreate(query.trim()))}>
            <Plus /> “{query.trim()}” 새 페이지 만들기
          </CommandItem>
        )}
        {tree && <CommandEmpty>맞는 페이지가 없습니다.</CommandEmpty>}
      </CommandList>
    </Command>
  );
}
