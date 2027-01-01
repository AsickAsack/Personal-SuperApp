import { isTauri } from "./db";

/** 안드로이드의 공유 창에서 이 앱으로 보낸 글. 명령은 src-tauri/gen/android의 SharedText.kt에 있다. */
export interface SharedTextSource {
  /** 받은 글을 한 번만 돌려준다. 없으면 null */
  take(): Promise<string | null>;
  watch(onAdded: () => void): Promise<void>;
}

declare global {
  interface Window {
    /** 화면 시험이 안드로이드 대신 끼우는 것 */
    __sharedText?: SharedTextSource;
  }
}

/** 공유를 받을 수 없는 기기(컴퓨터)에서는 null */
export const sharedTextSource: SharedTextSource | null = window.__sharedText ?? (isTauri() && /Android/.test(navigator.userAgent) ? android() : null);

function android(): SharedTextSource {
  const call = async <T>(command: string, args?: Record<string, unknown>) => (await import("@tauri-apps/api/core")).invoke<T>(`plugin:shared-text|${command}`, args);
  return {
    take: async () => (await call<{ text: string | null }>("take")).text,
    async watch(onAdded) {
      const { Channel } = await import("@tauri-apps/api/core");
      await call("watch", { onAdded: new Channel(onAdded) });
    },
  };
}
