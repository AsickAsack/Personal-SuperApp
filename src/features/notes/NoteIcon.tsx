import { BookMarked, FileText, Folder } from "lucide-react";
import type { NoteKind } from "@/data/notes";
import { cn } from "@/lib/utils";

const FALLBACK = { page: FileText, folder: Folder, group: BookMarked };

/** 페이지의 이모지. 없으면 종류에 맞는 모양 */
export function NoteIcon({ icon, kind = "page", className }: { icon?: string; kind?: NoteKind; className?: string }) {
  const Fallback = FALLBACK[kind];
  return icon ? (
    <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center text-[0.9375rem] leading-none", className)}>
      {icon}
    </span>
  ) : (
    <Fallback aria-hidden className={cn("size-4 shrink-0 text-muted-foreground", className)} />
  );
}
