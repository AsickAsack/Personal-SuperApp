import { useEffect } from "react";
import type { Repositories } from "@/data";
import { isTauri } from "@/data/db";

const tasks = new Set<() => Promise<unknown>>();

/** 잠시 미뤄 둔 저장이 있는 화면에서 등록한다. 창을 닫기 전에 불리고, 끝날 때까지 창이 기다린다. */
export function beforeClose(task: () => Promise<unknown>) {
  tasks.add(task);
  return () => void tasks.delete(task);
}

/** 쓰던 내용을 모두 저장하고, 서버에 닿으면 마저 올린다. 창을 닫거나 업데이트로 앱이 꺼지기 전에 부른다. */
export async function finishWork(repos: Repositories) {
  // 입력 칸은 벗어날 때 저장한다.
  (document.activeElement as HTMLElement | null)?.blur();
  await Promise.allSettled([...tasks].map((task) => task()));
  await repos.settled();
  await repos.sync.flush();
}

/** 창을 닫을 때 쓰던 내용을 모두 저장한 뒤 닫는다. */
export function useSafeClose(repos: Repositories) {
  useEffect(() => {
    if (!isTauri()) return;
    const listening = import("@tauri-apps/api/window").then(({ getCurrentWindow }) =>
      getCurrentWindow().onCloseRequested(() => finishWork(repos)),
    );
    return () => void listening.then((stop) => stop());
  }, [repos]);
}
