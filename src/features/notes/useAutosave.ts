import { useCallback, useEffect, useRef, useState } from "react";
import { beforeClose } from "@/app/closing";

export type SaveState = "saved" | "pending" | "error";

/** 마지막 변경 뒤 잠시 기다렸다 저장하고, 앱이 가려지거나 화면을 떠날 때는 바로 저장한다. */
export function useAutosave(save: () => Promise<void>, delay = 400) {
  const [state, setState] = useState<SaveState>("saved");
  const timer = useRef<number>(undefined);
  const dirty = useRef(false);
  const saving = useRef(0);
  const queue = useRef(Promise.resolve());
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });

  /** 남은 변경을 바로 저장하고, 앞선 저장까지 모두 끝나면 이행된다. */
  const flush = useCallback((): Promise<void> => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return queue.current;
    dirty.current = false;
    saving.current++;
    // save()는 호출 즉시 현재 내용을 읽어야 한다. 쓰기 순서는 queue가 지킨다.
    queue.current = queue.current.then(latest.current).then(
      () => setState(dirty.current ? "pending" : "saved"),
      (error) => {
        console.error(error);
        dirty.current = true;
        setState("error");
      },
    ).finally(() => saving.current--);
    return queue.current;
  }, []);

  const touch = useCallback(() => {
    dirty.current = true;
    setState("pending");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), delay);
  }, [delay, flush]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onPageHide = () => void flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    const stop = beforeClose(flush);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      void flush();
    };
  }, [flush]);

  /** 아직 저장소에 적히지 않은 변경이 있는지 */
  const isPending = useCallback(() => dirty.current || saving.current > 0, []);

  return { state, touch, flush, isPending };
}
