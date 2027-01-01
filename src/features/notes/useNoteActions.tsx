import { CopyPlus, CornerUpRight, FilePlus2, Star, StarOff, Trash2, type LucideIcon } from "lucide-react";
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { navigate, openNote, useRoute } from "@/app/router";
import type { NoteSummary } from "@/data/notes";
import { NotePicker } from "./NotePicker";
import { noteTitle, type NoteTree } from "./tree";

export interface NoteAction {
  id: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
  destructive?: boolean;
  /** 앞에 구분선 */
  separated?: boolean;
}

interface NoteActions {
  createNote: (parentId?: string | null) => Promise<void>;
  actionsFor: (note: NoteSummary) => NoteAction[];
}

const Context = createContext<NoteActions | null>(null);
export const useNoteActions = () => use(Context)!;

/** 사이드바와 편집기 머리글이 같은 명령을 쓴다. */
export function NoteActionsProvider({ tree, onCreated, children }: { tree?: NoteTree; onCreated?: (note: NoteSummary) => void; children: ReactNode }) {
  const { notes } = useRepos();
  const [currentId] = useRoute().params;
  const [moving, setMoving] = useState<NoteSummary>();

  const createNote = useCallback(
    async (parentId: string | null = null) => {
      const note = await notes.create({ parentId });
      onCreated?.(note);
      openNote(note.id);
    },
    [notes, onCreated],
  );

  const actionsFor = useCallback(
    (note: NoteSummary): NoteAction[] => [
      note.favoriteKey === null
        ? { id: "favorite", label: "즐겨찾기에 추가", icon: Star, run: () => void notes.setFavorite(note.id, true) }
        : { id: "favorite", label: "즐겨찾기에서 빼기", icon: StarOff, run: () => void notes.setFavorite(note.id, false) },
      { id: "child", label: "하위 페이지 추가", icon: FilePlus2, run: () => void createNote(note.id) },
      { id: "duplicate", label: "복제", icon: CopyPlus, run: () => void notes.duplicate(note.id).then((n) => openNote(n.id)) },
      { id: "move", label: "옮기기", icon: CornerUpRight, run: () => setMoving(note) },
      {
        id: "trash", label: "휴지통으로", icon: Trash2, destructive: true, separated: true,
        run: async () => {
          // 보고 있던 페이지나 그 상위를 지우면 메모 첫 화면으로 간다.
          if (currentId && (currentId === note.id || tree?.ancestors(currentId).some((a) => a.id === note.id))) navigate("notes");
          await notes.trash(note.id);
          toast(`“${noteTitle(note)}”을(를) 휴지통으로 옮겼습니다.`, {
            action: { label: "되돌리기", onClick: () => void notes.restore(note.id) },
          });
        },
      },
    ],
    [notes, createNote, currentId, tree],
  );

  const exclude = useCallback(
    (id: string) => !moving || id === moving.id || Boolean(tree?.ancestors(id).some((a) => a.id === moving.id)),
    [moving, tree],
  );
  const value = useMemo(() => ({ createNote, actionsFor }), [createNote, actionsFor]);
  return (
    <Context value={value}>
      {children}
      <NotePicker
        open={moving !== undefined}
        onOpenChange={(open) => !open && setMoving(undefined)}
        title={`“${noteTitle(moving)}”을(를) 옮길 곳`}
        allowRoot
        exclude={exclude}
        onPick={(parentId) => moving && void notes.move(moving.id, parentId)}
      />
    </Context>
  );
}
