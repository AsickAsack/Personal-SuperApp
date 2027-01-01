import { expect, test, vi } from "vitest";
import { androidUpdate, type Updater } from "./updater";
import { createUpdates } from "./updates";

const updater = (over: Partial<Updater> = {}): Updater => ({ currentVersion: async () => "1.0.0", check: async () => undefined, ...over });

test("새 버전이 없으면 최신이라고 알린다", async () => {
  const updates = createUpdates(updater(), async () => {});
  await updates.check();
  expect(updates.getState()).toMatchObject({ current: "1.0.0", status: "latest", available: undefined });
});

test("저절로 확인하다 실패하면 조용히 넘어가고, 직접 확인하면 알린다", async () => {
  const updates = createUpdates(updater({ check: () => Promise.reject(new Error("끊김")) }), async () => {});
  await updates.check({ quiet: true });
  expect(updates.getState().status).toBe("idle");
  await updates.check();
  expect(updates.getState()).toMatchObject({ status: "failed", step: "check", message: "Error: 끊김" });
});

test("다 받은 뒤, 설치하기 전에 쓰던 내용을 저장한다", async () => {
  const order: string[] = [];
  const updates = createUpdates(
    updater({
      check: async () => ({
        version: "1.1.0",
        notes: "",
        async install(onProgress, beforeInstall) {
          onProgress(0.5);
          expect(updates.getState()).toMatchObject({ status: "downloading", progress: 0.5 });
          order.push("받음");
          await beforeInstall();
          order.push("설치");
        },
      }),
    }),
    async () => void order.push("저장"),
  );
  await updates.check();
  await updates.install();
  expect(order).toEqual(["받음", "저장", "설치"]);
  expect(updates.getState().status).toBe("installing");
});

test("설치에 실패하면 다시 시도할 수 있고, 진행 중에는 겹쳐 시작하지 않는다", async () => {
  const install = vi.fn().mockRejectedValueOnce(new Error("서명이 다름")).mockReturnValue(new Promise(() => {}));
  const updates = createUpdates(updater({ check: async () => ({ version: "1.1.0", notes: "", install }) }), async () => {});
  await updates.check();
  await updates.install();
  expect(updates.getState()).toMatchObject({ status: "failed", step: "install", available: { version: "1.1.0" } });
  void updates.install();
  void updates.install();
  await updates.check();
  expect(install).toHaveBeenCalledTimes(2);
  expect(updates.getState().status).toBe("downloading");
});

test("안드로이드는 더 새 버전이고 APK가 있을 때만, 저장한 뒤 APK 주소를 연다", async () => {
  const android = { url: "https://example.com/app.apk" };
  const open = vi.fn(async () => {});
  expect(androidUpdate({ version: "1.9.0", android }, "1.9.0", open)).toBeUndefined();
  expect(androidUpdate({ version: "1.9.0", android }, "1.10.0", open)).toBeUndefined();
  expect(androidUpdate({ version: "1.10.0" }, "1.9.0", open)).toBeUndefined();

  const save = vi.fn(async () => expect(open).not.toHaveBeenCalled());
  const updates = createUpdates(updater({ check: async () => androidUpdate({ version: "1.10.0", android }, "1.9.0", open) }), save);
  await updates.check();
  await updates.install();
  expect(save).toHaveBeenCalledOnce();
  expect(open).toHaveBeenCalledWith(android.url);
  expect(updates.getState()).toMatchObject({ status: "idle", available: { version: "1.10.0", manual: true } });
});
