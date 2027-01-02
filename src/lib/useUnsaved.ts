import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";

/** 저장이 끝나기 전에 또 누른 것을 넘긴다. 두 번 빨리 눌러도 한 번만 저장된다. */
export function useOnce() {
  const busy = useRef(false);
  return useCallback(async (work: () => Promise<unknown>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await work();
    } finally {
      busy.current = false;
    }
  }, []);
}

/** 쓰던 것을 저장하지 않고 닫았을 때 이어 쓸 수 있게 알린다. 화면을 떠나면 이어 쓸 창이 없으므로 알림도 거둔다. */
export function useResume() {
  const shown = useRef<string | number>(undefined);
  useEffect(() => () => void (shown.current !== undefined && toast.dismiss(shown.current)), []);
  return useCallback((resume: () => void) => {
    shown.current = toast("저장하지 않고 닫았습니다.", { action: { label: "이어 쓰기", onClick: resume } });
  }, []);
}
