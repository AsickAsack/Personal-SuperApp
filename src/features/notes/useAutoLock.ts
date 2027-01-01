import { useEffect } from "react";
import type { NotesRepository } from "@/data/notes";

const IDLE = 10 * 60 * 1000;

/** 풀어 둔 그룹을 잊고 자리를 비워도 10분 동안 조작이 없으면 다시 잠근다. */
export function useAutoLock(notes: NotesRepository) {
  useEffect(() => {
    let last = Date.now();
    const check = () => Date.now() - last >= IDLE && notes.lock();
    // 잠자기에서 깨어난 직후의 첫 조작이 시간을 되돌리기 전에 먼저 확인한다.
    const active = () => {
      check();
      last = Date.now();
    };
    const events = ["pointerdown", "pointermove", "keydown", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, active, { capture: true, passive: true }));
    const timer = window.setInterval(check, 30_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active, { capture: true }));
      window.clearInterval(timer);
    };
  }, [notes]);
}
