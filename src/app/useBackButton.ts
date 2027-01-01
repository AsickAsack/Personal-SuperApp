import { useEffect } from "react";
import { isTauri } from "@/data/db";

const visible = (el: Element) => el.checkVisibility({ visibilityProperty: true }) && !el.closest("[inert]");

/**
 * 뒤로 가기로 닫을 것이 있으면 닫고 true를 돌려준다.
 * 메뉴와 창은 Esc로, 나머지는 data-back을 단 단추(서랍 덮개, 작업 상세 닫기 등)를 눌러 닫는다.
 */
export function goBackInPage() {
  if (document.querySelector("[data-state=open]:is([role=dialog], [role=alertdialog], [role=menu], [role=listbox])")) {
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    return true;
  }
  const button = [...document.querySelectorAll<HTMLElement>("[data-back]")].filter(visible).at(-1);
  button?.click();
  return button !== undefined;
}

/** 안드로이드의 뒤로 가기. 열린 창부터 닫고, 더 닫을 것이 없으면 앞 화면으로 간다. 첫 화면이면 앱을 나간다. */
export function useBackButton(leave: () => Promise<unknown>) {
  useEffect(() => {
    if (!isTauri() || !/Android/.test(navigator.userAgent)) return;
    const listening = import("@tauri-apps/api/app").then(({ onBackButtonPress, exit }) =>
      onBackButtonPress(({ canGoBack }) => {
        if (goBackInPage()) return;
        if (canGoBack) history.back();
        else void leave().finally(() => exit(0));
      }),
    );
    return () => void listening.then((l) => l.unregister());
  }, [leave]);
}
