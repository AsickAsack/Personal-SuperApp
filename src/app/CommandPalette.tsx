import { useEffect, useState } from "react";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_SPACE } from "@/data/spaces";
import { useApp } from "./context";
import { FEATURES } from "./features";
import { navigate, openNote, useRoute } from "./router";
import type { SearchResult } from "./search";
import { NotebookPen } from "lucide-react";

/** 모든 기능을 한 번에 찾는 창 (⌘/Ctrl+K) */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="top-[14%] max-w-2xl translate-y-0 gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">전체 검색</DialogTitle>
        <DialogDescription className="sr-only">제목과 본문에서 찾습니다.</DialogDescription>
        <Palette close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Palette({ close }: { close: () => void }) {
  const { repos, space } = useApp();
  const { feature } = useRoute();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; groups: { label: string; results: SearchResult[] }[] }>();
  const [selected, setSelected] = useState("");

  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(async () => {
      const groups = await Promise.all(
        FEATURES.filter((f) => f.search && (!f.shared || space.id === DEFAULT_SPACE || feature === f.id)).map(async (f) => ({ label: f.label, results: await f.search!(query, repos).catch(() => []) })),
      );
      if (!live) return;
      setFound({ query, groups: groups.filter((g) => g.results.length > 0) });
      const first = groups.find((g) => g.results.length > 0);
      setSelected(first ? `${first.label}:${first.results[0].id}` : "");
    }, query ? 80 : 0);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [query, repos, space.id, feature]);

  const run = (action: () => void) => () => {
    close();
    action();
  };
  const terms = (found?.query ?? "").trim().split(/\s+/).filter(Boolean);

  return (
    <Command shouldFilter={false} label="전체 검색" value={selected} onValueChange={setSelected}>
      <CommandInput value={query} onValueChange={setQuery} placeholder="제목과 본문에서 찾기" className="text-base" />
      <CommandList className="max-h-[26rem]">
        {found?.groups.map((group) => (
          <CommandGroup key={group.label} heading={found.query.trim() ? group.label : `최근 ${group.label}`}>
            {group.results.map((r) => (
              <CommandItem key={r.id} value={`${group.label}:${r.id}`} onSelect={run(r.open)} className="items-start py-1.5">
                <span className="grid h-5 place-items-center">{r.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 truncate"><Marked text={r.title} terms={terms} /></span>
                    <span className="shrink-0 text-xs text-muted-foreground">{r.meta}</span>
                  </span>
                  {r.snippet && <span className="block truncate text-xs leading-5 text-muted-foreground"><Marked text={r.snippet} terms={terms} /></span>}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {found && terms.length > 0 && found.groups.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">“{found.query.trim()}”을(를) 찾지 못했습니다.</p>}
        {!query && (
          <CommandGroup heading="바로 가기">
            <CommandItem value="new-note" onSelect={run(() => void repos.notes.create().then((n) => openNote(n.id)))}>
              <NotebookPen /> 새 페이지
            </CommandItem>
            {FEATURES.map(({ id, label, icon: Icon }) => (
              <CommandItem key={id} value={`go:${id}`} onSelect={run(() => navigate(id))}>
                <Icon /> {label}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
}

function Marked({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return text;
  const pattern = new RegExp(`(${terms.map((t) => t.normalize("NFC").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text.split(pattern).map((part, i) => (i % 2 ? <mark key={i} className="rounded-xs bg-primary/20 text-foreground">{part}</mark> : part));
}
