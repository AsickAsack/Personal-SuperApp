import { FileText, Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useRepos } from "@/app/context";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NoteSummary, SearchHit } from "@/data/notes";
import type { NoteTree } from "@/features/notes/tree";

/** 메모를 찾아 고르거나 새로 만드는 창 */
export function NotePicker(props: { tree: NoteTree | undefined; exclude: string[]; newTitle?: string; onPick: (noteId: string) => void; children: ReactNode }) {
  const { notes } = useRepos();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<(NoteSummary | SearchHit)[]>([]);
  const { tree, exclude } = props;

  useEffect(() => {
    if (!open) return;
    let live = true;
    const recent = () =>
      [...(tree?.byId.values() ?? [])].filter((n) => !tree!.isTrashed(n.id)).sort((a, b) => b.editedAt - a.editedAt).slice(0, 20);
    void (query.trim() ? notes.search(query, 20) : Promise.resolve(recent())).then((list) => live && setHits(list));
    return () => void (live = false);
  }, [open, query, tree, notes]);

  const pick = (id: string) => {
    setOpen(false);
    setQuery("");
    props.onPick(id);
  };
  const title = query.trim() || props.newTitle || "";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{props.children}</PopoverTrigger>
      <PopoverContent className="w-80 p-0">
        <Command shouldFilter={false}>
          <CommandInput value={query} onValueChange={setQuery} placeholder="메모 찾기" />
          <CommandList>
            <CommandGroup>
              <CommandItem value="new" onSelect={() => void notes.create({ title }).then((n) => pick(n.id))}>
                <Plus /> <span className="truncate">{title ? `"${title}" 새 메모 만들기` : "새 메모 만들기"}</span>
              </CommandItem>
              {hits
                .filter((n) => !exclude.includes(n.id))
                .map((n) => (
                  <CommandItem key={n.id} value={n.id} onSelect={() => pick(n.id)}>
                    {n.icon ? <span className="w-4 text-center">{n.icon}</span> : <FileText />}
                    <span className="truncate">{n.title || "제목 없음"}</span>
                  </CommandItem>
                ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
