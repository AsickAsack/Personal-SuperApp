import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * transform으로 자리를 정하는 가상 목록에서, rows가 바뀐 직후에만 줄이 미끄러지게 한다(motion.css의 [data-glide]).
 * 늘 켜 두면 스크롤로 새로 그린 줄까지 움직이므로 잠깐만 켠다. rows는 내용이 그대로면 같은 값이어야 한다(useMemo).
 */
export function useGlide(list: RefObject<HTMLElement | null>, rows: unknown) {
  const shown = useRef(rows);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || shown.current === rows) return;
    shown.current = rows;
    el.dataset.glide = "";
    const timer = window.setTimeout(() => delete el.dataset.glide, 250);
    return () => window.clearTimeout(timer);
  }, [list, rows]);
}
