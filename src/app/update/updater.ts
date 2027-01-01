import { isTauri } from "@/data/db";
import { openExternal } from "@/lib/openExternal";
import { plugins } from "../../../src-tauri/tauri.conf.json";

export interface AvailableUpdate {
  version: string;
  notes: string;
  /** 브라우저가 설치 파일을 받고 설치는 사람이 마저 한다. 앱이 꺼지지 않는다. */
  manual?: boolean;
  /** 받아서 확인한 뒤 설치하고 앱을 다시 켠다. beforeInstall은 다 받은 뒤, 앱이 꺼지기 직전에 불린다. */
  install(onProgress: (ratio: number | undefined) => void, beforeInstall: () => Promise<void>): Promise<void>;
}

export interface Updater {
  currentVersion(): Promise<string>;
  /** 새 버전이 없으면 undefined */
  check(): Promise<AvailableUpdate | undefined>;
}

/** 설치한 앱에서만 있다. 브라우저에서는 undefined. */
export function createUpdater(): Updater | undefined {
  if (!isTauri() || /iPhone|iPad/.test(navigator.userAgent)) return undefined;
  return /Android/.test(navigator.userAgent) ? androidUpdater : desktopUpdater;
}

const currentVersion = async () => (await import("@tauri-apps/api/app")).getVersion();

/** 받는 주소와 서명 확인용 공개 키는 src-tauri/tauri.conf.json의 plugins.updater에 있다. */
const desktopUpdater: Updater = {
  currentVersion,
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

/** 시험에서는 이 기계 안의 안내를 읽게 바꾼다(.github/workflows/build.yml). */
const LATEST: string = import.meta.env.VITE_LATEST_JSON ?? plugins.updater.endpoints[0];

/** 안드로이드는 앱이 스스로 바뀔 수 없다. 새 APK를 브라우저로 받게 하고, 같은 키로 서명했는지는 설치할 때 안드로이드가 확인한다. */
const androidUpdater: Updater = {
  currentVersion,
  async check() {
    const { fetch } = await import("@tauri-apps/plugin-http");
    const response = await fetch(LATEST, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return androidUpdate(await response.json(), await currentVersion(), openExternal);
  },
};

export function androidUpdate(latest: { version: string; notes?: string; android?: { url: string } }, current: string, open: (url: string) => Promise<void>): AvailableUpdate | undefined {
  const { version, notes = "", android } = latest;
  if (!android || !isNewer(version, current)) return undefined;
  return {
    version,
    notes,
    manual: true,
    async install(_, beforeInstall) {
      await beforeInstall();
      await open(android.url);
    },
  };
}

/** 1.10.0은 1.9.0보다 새 버전이다. */
function isNewer(version: string, than: string) {
  const [a, b] = [version, than].map((v) => v.split(".").map(Number));
  const at = a.findIndex((n, i) => n !== (b[i] ?? 0));
  return at >= 0 && a[at] > (b[at] ?? 0);
}
