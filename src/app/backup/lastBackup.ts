import { useSyncExternalStore } from "react";

const KEY = "last-backup";
const listeners = new Set<() => void>();
const read = () => Number(localStorage.getItem(KEY)) || null;

/** 이 기기에서 마지막으로 백업 파일을 만든 때 */
export function rememberBackup() {
  localStorage.setItem(KEY, String(Date.now()));
  listeners.forEach((l) => l());
}
export const useLastBackup = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, read);
