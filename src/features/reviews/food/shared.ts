import { useEffect, useSyncExternalStore } from "react";
import { sharedTextSource } from "@/data/sharedText";
import { openSection } from "../sections";
import { parseShared, type SharedPlace } from "./model";

/** 다른 앱에서 공유받아 아직 폼에 넣지 않은 가게 */
let waiting: SharedPlace | undefined;
const listeners = new Set<() => void>();
const set = (next: SharedPlace | undefined) => {
  waiting = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useWaitingPlace = () => useSyncExternalStore(subscribe, () => waiting);
export const clearWaitingPlace = () => set(undefined);

/** 지도 앱에서 "공유"로 보낸 가게를 받아 맛집 화면을 연다. 앱이 꺼져 있었으면 켜진 뒤에, 켜져 있으면 바로 받는다. */
export function useSharedPlaces() {
  useEffect(() => {
    const source = sharedTextSource;
    if (!source) return;
    const take = () =>
      void source
        .take()
        .then((text) => {
          if (!text) return;
          set(parseShared(text));
          if (!location.hash.includes("/reviews/food")) openSection("food");
        })
        .catch((e) => console.error(e));
    source.watch(take).catch((e) => console.error(e));
    take();
  }, []);
}
