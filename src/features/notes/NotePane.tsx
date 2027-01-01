import { useCallback, useEffect, useState } from "react";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import type { Note } from "@/data/notes";
import { Breadcrumbs } from "./Breadcrumbs";
import { CollectionView } from "./CollectionView";
import { NoteTreeContext, useTreeContext } from "./context";
import { LockScreen } from "./LockScreen";
import { NoteView } from "./NoteView";
import { NoteActionsProvider } from "./useNoteActions";
import { useNoteTree } from "./useNotes";

/**
 * 메모 화면 밖(프로젝트 문서 탭 등)에서 메모 하나를 바로 편집한다. 제목, 저장, 이전 버전까지 스스로 처리한다.
 * 높이가 정해진 flex 세로 상자 안에 둔다. noteId를 바꾸면 쓰던 내용을 저장하고 다른 메모를 연다.
 */
export function NotePane({ noteId, autoFocus = false }: { noteId: string; autoFocus?: boolean }) {
  const tree = useNoteTree();
  return (
    <NoteTreeContext value={tree}>
      <NoteActionsProvider tree={tree}>
        <LoadedNote noteId={noteId} autoFocus={autoFocus} embedded />
      </NoteActionsProvider>
    </NoteTreeContext>
  );
}

export function LoadedNote({ noteId, autoFocus, embedded = false }: { noteId: string; autoFocus: boolean; embedded?: boolean }) {
  const { notes } = useRepos();
  const tree = useTreeContext();
  const [loaded, setLoaded] = useState<{ id: string; note?: Note; lockedBy?: string; turn: number }>();
  const load = useCallback(async () => {
    const note = await notes.get(noteId);
    return { id: noteId, note, lockedBy: note ? undefined : await notes.lockedGroupOf(noteId) };
  }, [notes, noteId]);
  const apply = useCallback((next: Awaited<ReturnType<typeof load>>) => setLoaded((prev) => ({ ...next, turn: (prev?.turn ?? 0) + 1 })), []);

  useEffect(() => {
    let live = true;
    void load().then((next) => live && apply(next));
    return () => void (live = false);
  }, [load, apply]);
  const reload = useCallback(async () => apply(await load()), [load, apply]);

  const current = loaded?.id === noteId ? loaded : undefined;
  // 열어 둔 채 그룹이 잠기거나 휴지통에서 완전히 지운 경우. 방금 만든 페이지도 잠깐 트리에 없으므로 저장소에 다시 물어본다.
  const missing = current?.note !== undefined && tree !== undefined && !tree.byId.has(noteId);
  useEffect(() => {
    if (missing) void load().then((next) => next.note ?? apply(next));
  }, [missing, load, apply]);
  const reopened = current?.lockedBy !== undefined && tree !== undefined && !tree.isHidden(noteId);
  useEffect(() => {
    if (reopened) void reload();
  }, [reopened, reload]);

  const info = tree?.byId.get(noteId) ?? current?.note;
  const lockedGroup = info?.locked ? noteId : current?.lockedBy;
  if (current && lockedGroup) return <LockScreen key={lockedGroup} groupId={lockedGroup} embedded={embedded} />;
  if (current?.note && info && info.kind !== "page") return <CollectionView note={info} autoFocus={autoFocus} embedded={embedded} />;

  if (current?.note) {
    return <NoteView key={`${noteId}:${current.turn}`} note={current.note} autoFocus={autoFocus} embedded={embedded} onReload={reload} />;
  }
  return (
    <>
      {!embedded && <PageHeader>{info && <Breadcrumbs tree={tree} note={info} />}</PageHeader>}
      {current && <p className="p-10 text-center text-sm text-muted-foreground">이 페이지는 지워졌거나 이 공간에 없습니다.</p>}
    </>
  );
}
