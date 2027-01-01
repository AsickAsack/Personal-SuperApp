import { isTauri } from "./db";
import type { CardAlert } from "./inbox";

export interface CardAlertStatus {
  /** 설정에서 알림 읽기를 허용했는지 */
  granted: boolean;
  /** 알림을 읽기로 고른 앱 */
  packages: string[];
  /** 안드로이드가 내용을 가려서 읽지 못한 마지막 알림 */
  hidden: { appName: string; at: number } | null;
}

/** 안드로이드의 알림 읽기. 명령은 src-tauri/gen/android의 CardAlerts.kt에 있다. */
export interface CardAlertSource {
  status(): Promise<CardAlertStatus>;
  /** 가려진 알림 안내를 닫는다. 그 뒤에 또 가려지면 다시 나온다. */
  dismissHidden(): Promise<void>;
  choose(packages: string[]): Promise<void>;
  apps(): Promise<{ id: string; name: string }[]>;
  list(): Promise<CardAlert[]>;
  /** 저장소에 옮겨 적은 알림을 폰의 임시 보관함에서 지운다. */
  ack(ids: string[]): Promise<void>;
  watch(onAdded: () => void): Promise<void>;
  openSettings(): Promise<void>;
  openAppInfo(): Promise<void>;
}

declare global {
  interface Window {
    /** 화면 시험이 안드로이드 대신 끼우는 것 */
    __cardAlerts?: CardAlertSource;
  }
}

/** 알림을 읽을 수 없는 기기(컴퓨터)에서는 null */
export const cardAlertSource: CardAlertSource | null =
  window.__cardAlerts ?? (isTauri() && /Android/.test(navigator.userAgent) ? android() : null);

function android(): CardAlertSource {
  const call = async <T>(command: string, args?: Record<string, unknown>) => (await import("@tauri-apps/api/core")).invoke<T>(`plugin:card-alerts|${command}`, args);
  return {
    status: () => call("status"),
    dismissHidden: () => call("dismissHidden"),
    choose: (packages) => call("choose", { packages }),
    apps: async () => (await call<{ apps: { id: string; name: string }[] }>("apps")).apps,
    list: async () => (await call<{ alerts: CardAlert[] }>("list")).alerts,
    ack: (ids) => call("ack", { ids }),
    async watch(onAdded) {
      const { Channel } = await import("@tauri-apps/api/core");
      await call("watch", { onAdded: new Channel(onAdded) });
    },
    openSettings: () => call("settings"),
    openAppInfo: () => call("info"),
  };
}
