import { Fragment } from "react";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu";
import type { NoteAction } from "./useNoteActions";

/** 점 세 개 메뉴와 오른쪽 클릭 메뉴에 같은 명령을 그린다. */
export function NoteMenuItems({ actions, context }: { actions: NoteAction[]; context?: boolean }) {
  const [Item, Separator] = context ? [ContextMenuItem, ContextMenuSeparator] : [DropdownMenuItem, DropdownMenuSeparator];
  return actions.map((a, i) => (
    <Fragment key={a.id}>
      {a.separated && i > 0 && <Separator />}
      <Item variant={a.destructive ? "destructive" : "default"} onSelect={a.run}>
        <a.icon /> {a.label}
      </Item>
    </Fragment>
  ));
}
