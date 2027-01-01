import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useRepos } from "@/app/context";
import { openNote } from "@/app/router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Hint } from "@/components/ui/tooltip";
import { formatWhen } from "@/lib/formatWhen";
import { hangulIncludes } from "@/lib/hangul";
import { NoteIcon } from "./NoteIcon";
import { noteTitle, type NoteTree } from "./tree";

export function TrashDialog({ tree, open, onOpenChange }: { tree: NoteTree; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { notes } = useRepos();
  const [query, setQuery] = useState("");
  const [confirming, setConfirming] = useState<string>();
  const found = tree.trash.filter((n) => hangulIncludes(noteTitle(n), query));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-3">
        <DialogHeader>
          <DialogTitle>휴지통</DialogTitle>
          <DialogDescription>되살리면 원래 자리로 돌아갑니다. 완전히 지우면 하위 페이지까지 지워집니다.</DialogDescription>
        </DialogHeader>
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="휴지통에서 찾기" aria-label="휴지통에서 찾기" />
        <ul className="-mx-2 h-72 overflow-y-auto">
          {found.length === 0 && <li className="py-10 text-center text-sm text-muted-foreground">{query ? "맞는 페이지가 없습니다." : "휴지통이 비어 있습니다."}</li>}
          {found.map((n) => (
            <li key={n.id} className="flex h-11 items-center gap-2 rounded-md px-2 hover:bg-accent">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:underline"
                onClick={() => {
                  onOpenChange(false);
                  openNote(n.id);
                }}
              >
                <NoteIcon icon={n.icon} kind={n.kind} />
                <span className="truncate text-sm">{noteTitle(n)}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(n.trashedAt!)}</span>
              </button>
              {confirming === n.id ? (
                <>
                  <Button variant="destructive" size="xs" onClick={() => void notes.remove(n.id)}>
                    완전히 지우기
                  </Button>
                  <Button variant="ghost" size="xs" onClick={() => setConfirming(undefined)}>
                    취소
                  </Button>
                </>
              ) : (
                <>
                  <Hint label="되살리기">
                    <Button variant="ghost" size="icon-sm" aria-label={`${noteTitle(n)} 되살리기`} onClick={() => void notes.restore(n.id)}>
                      <RotateCcw />
                    </Button>
                  </Hint>
                  {!n.locked && (
                    <Hint label="완전히 지우기">
                      <Button variant="ghost" size="icon-sm" aria-label={`${noteTitle(n)} 완전히 지우기`} onClick={() => setConfirming(n.id)}>
                        <Trash2 />
                      </Button>
                    </Hint>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
