import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";

/** 페이지의 이모지. 없으면 문서 모양 */
export function NoteIcon({ icon, className }: { icon?: string; className?: string }) {
  return icon ? (
    <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center text-[0.9375rem] leading-none", className)}>
      {icon}
    </span>
  ) : (
    <FileText aria-hidden className={cn("size-4 shrink-0 text-muted-foreground", className)} />
  );
}
