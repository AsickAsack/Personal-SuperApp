import type { TouchEvent } from "react";

const DISTANCE = 56;

/** 손가락으로 옆으로 밀어 앞뒤로 넘긴다. 요소에 {...swipe(step)}으로 단다. 길게 눌러 끄는 중에는 넘기지 않는다. */
export function swipe(step: (direction: 1 | -1) => void) {
  return {
    onTouchStart(e: TouchEvent<HTMLElement>) {
      if (e.touches.length !== 1) return;
      const { clientX: x, clientY: y } = e.touches[0];
      const box = e.currentTarget;
      const stop = () => {
        box.removeEventListener("touchend", end);
        box.removeEventListener("touchcancel", stop);
        box.removeEventListener("touchstart", more);
      };
      const more = (ev: globalThis.TouchEvent) => ev.touches.length > 1 && stop();
      const end = (ev: globalThis.TouchEvent) => {
        stop();
        const dx = ev.changedTouches[0].clientX - x;
        const dy = ev.changedTouches[0].clientY - y;
        if (Math.abs(dx) > DISTANCE && Math.abs(dx) > 2 * Math.abs(dy) && !document.body.classList.contains(DRAGGING)) step(dx < 0 ? 1 : -1);
      };
      box.addEventListener("touchend", end);
      box.addEventListener("touchcancel", stop);
      box.addEventListener("touchstart", more);
    },
  };
}

/** 끄는 동안 body에 붙는 클래스 (drag.ts) */
export const DRAGGING = "select-none";
