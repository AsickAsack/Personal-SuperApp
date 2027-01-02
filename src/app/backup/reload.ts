import { useEffect } from "react";
import { toast } from "sonner";

const KEY = "after-reload";

/** 화면을 처음부터 다시 연다. 저장소에서 모두 새로 읽고, 알릴 말은 다시 연 뒤에 보여 준다. */
export function reloadWith(text: string) {
  sessionStorage.setItem(KEY, text);
  location.reload();
}

export function useReloadMessage() {
  useEffect(() => {
    const text = sessionStorage.getItem(KEY);
    if (!text) return;
    sessionStorage.removeItem(KEY);
    toast(text);
  }, []);
}
