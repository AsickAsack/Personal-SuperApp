import type { AvailableUpdate, Updater } from "./updater";

export type UpdateState = {
  current?: string;
  /** 찾은 새 버전. 설치에 실패해도 다시 시도할 수 있게 남긴다. */
  available?: AvailableUpdate;
} & (
  | { status: "idle" | "checking" | "latest" | "installing" }
  | { status: "downloading"; progress?: number }
  | { status: "failed"; step: "check" | "install"; message: string }
);

/** 업데이트의 진행 상태. 화면과 떼어 두어 혼자 시험할 수 있다. */
export function createUpdates(updater: Updater, beforeInstall: () => Promise<void>) {
  let state: UpdateState = { status: "idle" };
  const listeners = new Set<() => void>();
  const set = (next: UpdateState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const busy = () => state.status === "checking" || state.status === "downloading" || state.status === "installing";
  const kept = () => ({ current: state.current, available: state.available });
  void updater.currentVersion().then((current) => set({ ...state, current }));

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** quiet: 저절로 확인할 때. 인터넷이 끊겨 있어도 알리지 않는다. */
    async check({ quiet = false } = {}) {
      if (busy()) return;
      set({ ...kept(), status: "checking" });
      try {
        const available = await updater.check();
        set({ current: state.current, available, status: available ? "idle" : "latest" });
      } catch (e) {
        set(quiet ? { ...kept(), status: "idle" } : { ...kept(), status: "failed", step: "check", message: String(e) });
      }
    },
    async install() {
      const { available } = state;
      if (!available || busy()) return;
      set({ ...kept(), status: "downloading" });
      try {
        await available.install(
          (progress) => set({ ...kept(), status: "downloading", progress }),
          async () => {
            set({ ...kept(), status: "installing" });
            await beforeInstall();
          },
        );
        // 받기는 브라우저가 이어서 한다. 다시 받을 수 있게 처음으로 돌아간다.
        if (available.manual) set({ ...kept(), status: "idle" });
      } catch (e) {
        set({ ...kept(), status: "failed", step: "install", message: String(e) });
      }
    },
  };
}

export type Updates = ReturnType<typeof createUpdates>;
