import { useEffect, useState } from "react";
import { useRepos } from "@/app/context";
import { buildTree, type NoteTree } from "./tree";

/** 모든 페이지의 정보. 어디서 고치든 자동으로 다시 읽는다. 처음 읽기 전에는 undefined. */
export function useNoteTree(): NoteTree | undefined {
  const { notes } = useRepos();
  const [tree, setTree] = useState<NoteTree>();
  useEffect(() => {
    let live = true;
    let latest = 0;
    const load = () => {
      const turn = ++latest;
      void notes.overview().then((all) => live && turn === latest && setTree(buildTree(all.notes, all.hidden)));
    };
    load();
    const stop = notes.subscribe(load);
    return () => {
      live = false;
      stop();
    };
  }, [notes]);
  return tree;
}
