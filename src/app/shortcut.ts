import { useEffect, useRef } from "react";

export const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
/** 화면에 보여줄 단축키 이름. 맥은 ⌘K, 나머지는 Ctrl+K */
export const shortcut = (key: string, shift = false) =>
  isMac ? `${shift ? "⇧" : ""}⌘${key}` : `Ctrl+${shift ? "Shift+" : ""}${key}`;

/** ⌘/Ctrl 단축키. 한글 자판에서도 되도록 글자가 아닌 자판 위치(event.code)로 비교한다. */
export function useShortcut(code: string, run: () => void, { shift = false } = {}) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== code || !(isMac ? e.metaKey : e.ctrlKey) || e.shiftKey !== shift || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      latest.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [code, shift]);
}
