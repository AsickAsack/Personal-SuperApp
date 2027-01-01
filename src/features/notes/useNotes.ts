import { useEffect, useMemo, useState } from "react";
import { useRepos } from "@/app/context";
import type { NoteSummary } from "@/data/notes";
import { buildTree, type NoteTree } from "./tree";

/** 모든 페이지의 정보. 어디서 고치든 자동으로 다시 읽는다. 처음 읽기 전에는 undefined. */
export function useNoteTree(): NoteTree | undefined {
  const { notes } = useRepos();
  const [list, setList] = useState<NoteSummary[]>();
  useEffect(() => {
    let live = true;
    let latest = 0;
    const load = () => {
      const turn = ++latest;
      void notes.list().then((next) => live && turn === latest && setList(next));
    };
    load();
    const stop = notes.subscribe(load);
    return () => {
      live = false;
      stop();
    };
  }, [notes]);
  return useMemo(() => list && buildTree(list), [list]);
}
