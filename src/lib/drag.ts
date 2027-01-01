import type { PointerEvent as ReactPointerEvent } from "react";

interface DragHandlers {
  /** 4px 이상 움직여 끌기가 시작된 뒤부터 불린다. */
  onMove(e: PointerEvent): void;
  onDrop(e: PointerEvent): void;
  /** Esc를 누르거나 끌기가 끊겼을 때 */
  onCancel(): void;
  /** 끌지 않고 뗐을 때 */
  onClick?(e: PointerEvent): void;
}

/** 마우스와 펜으로 끌기. 손가락은 화면 스크롤에 쓰므로 누르기만 처리한다. */
export function startDrag(down: ReactPointerEvent, handlers: DragHandlers) {
  if (down.button !== 0) return;
  const { pointerId, clientX, clientY } = down;
  const draggable = down.pointerType !== "touch";
  let dragging = false;

  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    if (!dragging) {
      if (Math.hypot(e.clientX - clientX, e.clientY - clientY) < 4) return;
      if (!draggable) return finish();
      dragging = true;
      document.body.classList.add("select-none");
      window.getSelection()?.removeAllRanges();
    }
    handlers.onMove(e);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    const dropped = dragging;
    finish();
    if (dropped) {
      // 끌기 뒤에 따라오는 click이 버튼을 누르지 않게 한다.
      const swallow = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }));
      handlers.onDrop(e);
    } else handlers.onClick?.(e);
  };
  const cancel = () => {
    finish();
    handlers.onCancel();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      cancel();
    }
  };
  function finish() {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", key, { capture: true });
    document.body.classList.remove("select-none");
  }
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("keydown", key, { capture: true });
}

/** 포인터 아래에서 data 속성을 가진 가장 가까운 요소를 찾는다. */
export function elementAt(e: { clientX: number; clientY: number }, selector: string): HTMLElement | undefined {
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    const found = el.closest<HTMLElement>(selector);
    if (found) return found;
  }
}

/** 끄는 동안 가장자리에 닿으면 스크롤한다. */
export function edgeScroll(el: HTMLElement | null, e: PointerEvent, margin = 36) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const speed = (near: number, far: number) => (near < margin ? near - margin : far < margin ? margin - far : 0) / 3;
  el.scrollBy(speed(e.clientX - r.left, r.right - e.clientX), speed(e.clientY - r.top, r.bottom - e.clientY));
}
