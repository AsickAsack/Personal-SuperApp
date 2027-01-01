import { useSyncExternalStore } from "react";
import { useRepos } from "@/app/context";

export function useSync() {
  const { sync } = useRepos();
  return { sync, status: useSyncExternalStore(sync.subscribe, sync.status) };
}
