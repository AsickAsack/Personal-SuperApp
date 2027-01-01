import { useEffect, useMemo, useState } from "react";
import type { Storage } from "@/data";
import { DEFAULT_SPACE, type Space } from "@/data/spaces";
import { switchSpace, useRoute } from "./router";

/** 공간 목록과 지금 공간. 처음 읽기 전에는 undefined. */
export function useSpaces({ spaces: repo }: Storage): { spaces: Space[]; space: Space } | undefined {
  const { space: id } = useRoute();
  const [spaces, setSpaces] = useState<Space[]>();
  useEffect(() => {
    let live = true;
    let latest = 0;
    const load = () => {
      const turn = ++latest;
      void repo.list().then((list) => live && turn === latest && setSpaces(list));
    };
    load();
    const stop = repo.subscribe(load);
    return () => {
      live = false;
      stop();
    };
  }, [repo]);

  const found = spaces?.find((s) => s.id === id);
  // 지운 공간의 주소면 기본 공간으로 간다.
  useEffect(() => {
    if (spaces && !found) switchSpace(DEFAULT_SPACE);
  }, [spaces, found]);
  const space = found ?? spaces?.find((s) => s.id === DEFAULT_SPACE);
  return useMemo(() => (spaces && space ? { spaces, space } : undefined), [spaces, space]);
}
