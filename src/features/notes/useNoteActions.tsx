import { ArrowRightLeft, CopyPlus, CornerUpRight, FilePlus2, FolderPlus, KeyRound, Lock, LockOpen, Star, StarOff, Trash2, type LucideIcon } from "lucide-react";
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { MoveToSpace, useCanMoveSpace } from "@/app/MoveToSpace";
import { navigate, openNote, useRoute } from "@/app/router";
import { PasswordDialog } from "@/components/lock/PasswordDialog";
import { canContain, type NoteKind, type NoteSummary } from "@/data/notes";
import { NewGroupDialog } from "./NewGroupDialog";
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
  createNote: (parentId?: string | null, kind?: Exclude<NoteKind, "group">) => Promise<void>;
  /** 이름과 표지를 묻고 그룹을 만든다. */
  createGroup: () => void;
  /** 그룹에 비밀번호를 걸거나 바꾸는 창을 연다. */
  askPassword: (group: NoteSummary) => void;
  actionsFor: (note: NoteSummary) => NoteAction[];
}

const Context = createContext<NoteActions | null>(null);
export const useNoteActions = () => use(Context)!;

/** 사이드바와 편집기 머리글이 같은 명령을 쓴다. */
export function NoteActionsProvider({ tree, onCreated, children }: { tree?: NoteTree; onCreated?: (note: NoteSummary) => void; children: ReactNode }) {
  const { notes } = useRepos();
  const [currentId] = useRoute().params;
  const canMoveSpace = useCanMoveSpace();
  const [moving, setMoving] = useState<NoteSummary>();
  const [movingSpace, setMovingSpace] = useState<NoteSummary>();
  const [grouping, setGrouping] = useState(false);
  const [protecting, setProtecting] = useState<NoteSummary>();

  const createNote = useCallback(
    async (parentId: string | null = null, kind: NoteKind = "page") => {
      const note = await notes.create({ parentId, kind });
      onCreated?.(note);
      openNote(note.id);
    },
    [notes, onCreated],
  );

  /** 보고 있던 페이지나 그 상위가 사라지기 전에 메모 첫 화면으로 간다. */
  const leave = useCallback(
    (note: NoteSummary) => {
      if (currentId && (currentId === note.id || tree?.ancestors(currentId).some((a) => a.id === note.id))) navigate("notes");
    },
    [currentId, tree],
  );

  const actionsFor = useCallback(
    (note: NoteSummary): NoteAction[] => {
      // 잠긴 그룹은 비밀번호를 넣기 전에는 지우거나 바꿀 수 없다.
      if (note.locked) return [{ id: "unlock", label: "잠금 풀기", icon: LockOpen, run: () => openNote(note.id) }];
      const actions: NoteAction[] = [];
      if (note.kind !== "group") {
        actions.push(
          note.favoriteKey === null
            ? { id: "favorite", label: "즐겨찾기에 추가", icon: Star, run: () => void notes.setFavorite(note.id, true) }
            : { id: "favorite", label: "즐겨찾기에서 빼기", icon: StarOff, run: () => void notes.setFavorite(note.id, false) },
        );
      }
      actions.push({ id: "child", label: note.kind === "page" ? "하위 페이지 추가" : "새 페이지", icon: FilePlus2, run: () => void createNote(note.id) });
      if (canContain(note.kind, "folder")) actions.push({ id: "folder", label: "새 폴더", icon: FolderPlus, run: () => void createNote(note.id, "folder") });
      if (note.kind === "group") {
        actions.push({ id: "password", label: note.hasLock ? "비밀번호 바꾸기" : "비밀번호 걸기", icon: KeyRound, separated: true, run: () => setProtecting(note) });
        if (note.hasLock) {
          actions.push(
            { id: "lock", label: "지금 잠그기", icon: Lock, run: () => notes.lock(note.id) },
            { id: "unprotect", label: "비밀번호 없애기", icon: LockOpen, run: () => void notes.removePassword(note.id).then(() => toast(`“${noteTitle(note)}”의 비밀번호를 없앴습니다.`)) },
          );
        }
      } else {
        actions.push(
          { id: "duplicate", label: "복제", icon: CopyPlus, run: () => void notes.duplicate(note.id).then((n) => openNote(n.id)) },
          { id: "move", label: "옮기기", icon: CornerUpRight, run: () => setMoving(note) },
        );
      }
      if (canMoveSpace) actions.push({ id: "space", label: "다른 공간으로 옮기기", icon: ArrowRightLeft, run: () => setMovingSpace(note) });
      actions.push({
        id: "trash", label: "휴지통으로", icon: Trash2, destructive: true, separated: true,
        run: async () => {
          leave(note);
          await notes.trash(note.id);
          toast(`“${noteTitle(note)}”을(를) 휴지통으로 옮겼습니다.`, {
            action: { label: "되돌리기", onClick: () => void notes.restore(note.id) },
          });
        },
      });
      return actions;
    },
    [notes, createNote, leave, canMoveSpace],
  );

  const exclude = useCallback(
    (id: string) => !moving || id === moving.id || !canContain(tree?.byId.get(id)?.kind ?? "page", moving.kind) || Boolean(tree?.ancestors(id).some((a) => a.id === moving.id)),
    [moving, tree],
  );
  const value = useMemo(
    () => ({ createNote, actionsFor, createGroup: () => setGrouping(true), askPassword: setProtecting }),
    [createNote, actionsFor],
  );
  return (
    <Context value={value}>
      {children}
      <NotePicker
        open={moving !== undefined}
        onOpenChange={(open) => !open && setMoving(undefined)}
        title={`“${noteTitle(moving)}”을(를) 옮길 곳`}
        allowRoot
        containers
        exclude={exclude}
        onPick={(parentId) => moving && void notes.move(moving.id, parentId)}
      />
      <MoveToSpace
        name={movingSpace && noteTitle(movingSpace)}
        description="안에 있는 것까지 모두 함께 옮깁니다. 이 공간에 남는 메모나 프로젝트와의 연결은 보이지 않게 됩니다."
        onMove={async (spaceId) => {
          if (!movingSpace) return;
          leave(movingSpace);
          await notes.moveToSpace(movingSpace.id, spaceId);
        }}
        onClose={() => setMovingSpace(undefined)}
      />
      <NewGroupDialog open={grouping} onOpenChange={setGrouping} onCreate={(title, cover) => void notes.create({ kind: "group", title, cover }).then((g) => openNote(g.id))} />
      <PasswordDialog
        open={protecting !== undefined}
        changing={protecting?.hasLock ?? false}
        description={`잠그면 “${noteTitle(protecting)}” 안의 메모가 목록, 검색, 프로젝트에서 모두 가려집니다.`}
        onSave={(password, hint) => notes.setPassword(protecting!.id, password, hint)}
        onLock={() => notes.lock(protecting!.id)}
        onClose={() => setProtecting(undefined)}
      />
    </Context>
  );
}
