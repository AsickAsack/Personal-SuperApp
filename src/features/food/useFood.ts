import { useEffect, useMemo } from "react";
import { useRepos } from "@/app/context";
import type { FoodData } from "@/data/food";
import { useRemembered } from "@/lib/useRemembered";
import { summarize } from "./model";

/** 저장소의 모든 맛집. 처음 읽는 동안에는 undefined */
export function useFood() {
  const { food: repo } = useRepos();
  const [data, setData] = useRemembered<FoodData | undefined>(repo, "data", undefined);
  useEffect(() => {
    let turn = 0;
    const load = () => {
      const mine = ++turn;
      void repo.load().then((next) => mine === turn && setData(next));
    };
    load();
    const stop = repo.subscribe(load);
    return () => {
      turn = -1;
      stop();
    };
  }, [repo, setData]);
  return useMemo(() => data && summarize(data), [data]);
}
