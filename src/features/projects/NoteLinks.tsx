import { useState, type ReactNode } from "react";
import { useRepos } from "@/app/context";
import { NotePicker } from "@/features/notes/NotePicker";

/** 누르면 메모를 고르거나 새로 만드는 창을 연다. */
export function LinkNote(props: { exclude: string[]; onPick: (noteId: string) => void; children: (open: () => void) => ReactNode }) {
  const { notes } = useRepos();
  const [open, setOpen] = useState(false);
  return (
    <>
      {props.children(() => setOpen(true))}
      <NotePicker
        open={open}
        onOpenChange={setOpen}
        title="연결할 메모를 찾거나 새로 만들기"
        exclude={(id) => props.exclude.includes(id)}
        onPick={(id) => id && props.onPick(id)}
        onCreate={(title) => void notes.create({ title }).then((n) => props.onPick(n.id))}
      />
    </>
  );
}
