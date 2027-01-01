import { isTauri } from "@/data/db";

export interface AvailableUpdate {
  version: string;
  notes: string;
  /** 받아서 확인한 뒤 설치하고 앱을 다시 켠다. beforeInstall은 다 받은 뒤, 앱이 꺼지기 직전에 불린다. */
  install(onProgress: (ratio: number | undefined) => void, beforeInstall: () => Promise<void>): Promise<void>;
}

export interface Updater {
  currentVersion(): Promise<string>;
  /** 새 버전이 없으면 undefined */
  check(): Promise<AvailableUpdate | undefined>;
}

/** 설치한 컴퓨터 앱에서만 있다. 브라우저와 폰에서는 undefined. */
export const createUpdater = (): Updater | undefined => (isTauri() && !/Android|iPhone|iPad/.test(navigator.userAgent) ? tauriUpdater : undefined);

/** 받는 주소와 서명 확인용 공개 키는 src-tauri/tauri.conf.json의 plugins.updater에 있다. */
const tauriUpdater: Updater = {
  async currentVersion() {
    return (await import("@tauri-apps/api/app")).getVersion();
  },
  async check() {
    const update = await (await import("@tauri-apps/plugin-updater")).check({ timeout: 15_000 });
    if (!update) return undefined;
    return {
      version: update.version,
      notes: update.body ?? "",
      async install(onProgress, beforeInstall) {
        let total: number | undefined;
        let received = 0;
        await update.download((e) => {
          if (e.event === "Started") total = e.data.contentLength;
          if (e.event === "Progress") received += e.data.chunkLength;
          onProgress(total && Math.min(1, received / total));
        });
        await beforeInstall();
        // 윈도우는 여기서 앱이 꺼지고, 설치 프로그램이 새 버전을 다시 켠다.
        await update.install();
        await (await import("@tauri-apps/plugin-process")).relaunch();
      },
    };
  },
};
