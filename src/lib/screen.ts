import { useLayoutEffect, useState, useSyncExternalStore, type RefObject } from "react";

/** 폰 폭. index.css의 --breakpoint-md, rail 변형과 같은 값이다. 폴드를 펼치면 세로로 들어도 이보다 넓다. */
const WIDE = "(min-width: 37.5rem)";
const RAIL = "(min-width: 37.5rem) and (pointer: coarse), (min-width: 37.5rem) and (max-width: 47.99rem)";

/** 손가락으로 쓰는 기기인지. 기기가 바뀌지 않으므로 줄 높이 같은 상수에도 쓴다. */
export const TOUCH = window.matchMedia("(pointer: coarse)").matches;

export function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
  );
}

/** phone: 접은 폴드와 일반 폰, rail: 펼친 폴드와 태블릿, desktop: 컴퓨터 */
export type Layout = "phone" | "rail" | "desktop";
export function useLayout(): Layout {
  const wide = useMedia(WIDE);
  const rail = useMedia(RAIL);
  return !wide ? "phone" : rail ? "rail" : "desktop";
}

/** 놓인 칸이 width보다 좁은지. 창이 아니라 칸을 재므로 사이드바나 패널을 열어도 맞는다. */
export function useNarrow(ref: RefObject<HTMLElement | null>, width: number) {
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setNarrow(el.clientWidth < width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, width]);
  return narrow;
}

const editing = () => !!document.activeElement?.matches("input, textarea, [contenteditable=true]");
let full = { width: 0, height: 0 };
function keyboardOpen() {
  const [width, height] = [window.innerWidth, window.innerHeight];
  full = { width, height: width === full.width ? Math.max(height, full.height) : height };
  return TOUCH && full.height - height > 150 && editing();
}
/** 화면 키보드가 올라와 있는지. 키보드만큼 창이 낮아진 것과 글 쓰는 칸에 있는지를 함께 본다. */
export function useKeyboard() {
  return useSyncExternalStore((changed) => {
    window.addEventListener("resize", changed);
    document.addEventListener("focusin", changed);
    document.addEventListener("focusout", changed);
    return () => {
      window.removeEventListener("resize", changed);
      document.removeEventListener("focusin", changed);
      document.removeEventListener("focusout", changed);
    };
  }, keyboardOpen);
}
