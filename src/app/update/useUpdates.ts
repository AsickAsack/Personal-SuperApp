import { useEffect, useState, useSyncExternalStore } from "react";
import { finishWork } from "../closing";
import { useRepos } from "../context";
import { createUpdater } from "./updater";
import { createUpdates } from "./updates";

const FIRST_CHECK = 5_000;
const INTERVAL = 6 * 60 * 60 * 1000;
const nothing = () => () => undefined;

/** 새 버전을 저절로 확인한다. 업데이트할 수 없는 곳에서는 undefined. 앱에서 한 번만 쓴다. */
export function useUpdates() {
  const repos = useRepos();
  const [updates] = useState(() => {
    const updater = createUpdater();
    return updater && createUpdates(updater, () => finishWork(repos));
  });
  const state = useSyncExternalStore(updates?.subscribe ?? nothing, () => updates?.getState());
  useEffect(() => {
    if (!updates) return;
    const check = () => void updates.check({ quiet: true });
    const first = window.setTimeout(check, FIRST_CHECK);
    const timer = window.setInterval(check, INTERVAL);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [updates]);
  return updates && state && { updates, state };
}
