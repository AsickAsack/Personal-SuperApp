import { useEffect } from "react";

/** 파일을 받지 않는 곳에 놓으면 웹뷰가 그 파일을 열면서 앱 화면이 사라진다. 아무도 받지 않은 파일은 놓지 못하게 막는다. */
export function useFileDropGuard() {
  useEffect(() => {
    const guard = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files") || (e.target as Element).closest?.("input[type=file]")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", guard);
    window.addEventListener("drop", guard);
    return () => {
      window.removeEventListener("dragover", guard);
      window.removeEventListener("drop", guard);
    };
  }, []);
}
