import type { PointerEvent as ReactPointerEvent } from "react";
import { DRAGGING } from "./swipe";

/** 손가락은 이만큼 누르고 있어야 끌기가 된다. 그 전에 움직이면 화면 스크롤로 본다. */
const HOLD = 350;

/** 손가락이 무언가를 집고 있는지. 그동안은 화면이 함께 스크롤되지 않게 한다. */
let holding = false;
// 누른 뒤에 붙이면 크롬이 이번 손짓에는 쓰지 않으므로 미리 붙여 둔다. 스크롤이 시작된 뒤에는 기다리지 않아 느려지지 않는다.
const still = (e: Event) => holding && e.cancelable && e.preventDefault();
window.addEventListener("touchmove", still, { passive: false });

interface DragHandlers {
  /** 4px 이상 움직여 끌기가 시작된 뒤부터 불린다. */
  onMove(e: PointerEvent): void;
  onDrop(e: PointerEvent): void;
  /** Esc를 누르거나 끌기가 끊겼을 때 */
  onCancel(): void;
  /** 끌지 않고 뗐을 때 */
  onClick?(e: PointerEvent): void;
}

/** 마우스와 펜은 바로, 손가락은 길게 누른 뒤 끈다. */
export function startDrag(down: ReactPointerEvent, handlers: DragHandlers) {
  if (down.button !== 0) return;
  const { pointerId, clientX, clientY } = down;
  const touch = down.pointerType === "touch";
  let dragging = false;
  let held = !touch;
  const begin = () => {
    dragging = true;
    document.body.classList.add(DRAGGING);
    window.getSelection()?.removeAllRanges();
  };
  const timer = touch
    ? window.setTimeout(() => {
        held = holding = true;
        begin();
        // 다른 주나 칸으로 옮겨 그리면서 집은 요소가 사라지면 손짓이 window까지 올라오지 않아 그 요소에도 붙인다.
        down.target.addEventListener("touchmove", still, { passive: false });
        // 움직이기 전에도 집은 것이 표시되게 한다.
        handlers.onMove(down.nativeEvent);
      }, HOLD)
    : undefined;
  // 길게 누르기 메뉴가 뜨지 않게 한다.
  const menu = (e: Event) => touch && e.preventDefault();

  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    if (!dragging) {
      if (Math.hypot(e.clientX - clientX, e.clientY - clientY) < (touch ? 10 : 4)) return;
      if (!held) return finish();
      begin();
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
    window.clearTimeout(timer);
    if (touch) holding = false;
    window.removeEventListener("contextmenu", menu, { capture: true });
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", key, { capture: true });
    // 손을 뗀 뒤에 오는 touchend(옆으로 밀기)가 끌기였는지 알 수 있게 조금 늦게 지운다.
    setTimeout(() => document.body.classList.remove(DRAGGING));
  }
  window.addEventListener("contextmenu", menu, { capture: true });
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
