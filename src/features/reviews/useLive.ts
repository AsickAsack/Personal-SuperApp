import { useEffect } from "react";
import type { Listener } from "@/data/rows";
import { useRemembered } from "@/lib/useRemembered";

interface Source<T> {
  load(): Promise<T>;
  subscribe(listener: Listener): () => void;
}
/** 저장소의 모든 것. 바뀔 때마다 다시 읽고, 처음 읽는 동안에는 undefined */
export function useLive<T>(repo: Source<T>) {
  const [data, setData] = useRemembered<T | undefined>(repo, "data", undefined);
  useEffect(() => {
    let turn = 0;
    const load = async () => {
      const mine = ++turn;
      const next = await repo.load();
      if (mine === turn) setData(next);
    };
    void load();
    const stop = repo.subscribe(load);
    return () => {
      turn = -1;
      stop();
    };
  }, [repo, setData]);
  return data;
}
