import { RotateCcw } from "lucide-react";
import { useRepos } from "@/app/context";
import { Button } from "@/components/ui/button";
import type { NoteSummary } from "@/data/notes";
import type { NoteTree } from "./tree";

export function TrashBanner({ tree, note }: { tree?: NoteTree; note: NoteSummary }) {
  const { notes } = useRepos();
  if (!tree?.isTrashed(note.id)) return null;
  return (
    <div className="flex shrink-0 items-center justify-center gap-3 bg-destructive/10 px-4 py-2 text-sm text-destructive">
      {note.trashedAt === null ? "이것을 담은 곳이 휴지통에 있습니다." : "휴지통에 있습니다."}
      {note.trashedAt !== null && (
        <Button variant="outline" size="xs" className="text-foreground" onClick={() => void notes.restore(note.id)}>
          <RotateCcw /> 되살리기
        </Button>
      )}
    </div>
  );
}
