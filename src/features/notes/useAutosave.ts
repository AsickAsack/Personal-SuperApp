import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "saved" | "pending" | "error";

/** 마지막 변경 뒤 잠시 기다렸다 저장하고, 앱이 가려지거나 화면을 떠날 때는 바로 저장한다. */
export function useAutosave(save: () => Promise<void>, delay = 400) {
  const [state, setState] = useState<SaveState>("saved");
  const timer = useRef<number>(undefined);
  const dirty = useRef(false);
  const queue = useRef(Promise.resolve());
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    // save()는 호출 즉시 현재 내용을 읽어야 한다. 쓰기 순서는 queue가 지킨다.
    queue.current = queue.current.then(latest.current).then(
      () => setState(dirty.current ? "pending" : "saved"),
      (error) => {
        console.error(error);
        dirty.current = true;
        setState("error");
      },
    );
  }, []);

  const touch = useCallback(() => {
    dirty.current = true;
    setState("pending");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, delay);
  }, [delay, flush]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  return { state, touch, flush };
}
