import { useMemo } from "react";
import { useRepos } from "@/app/context";
import { useLive } from "../useLive";
import { summarize } from "./model";

/** 저장소의 모든 맛집. 처음 읽는 동안에는 undefined */
export function useFood() {
  const data = useLive(useRepos().food);
  return useMemo(() => data && summarize(data), [data]);
}
