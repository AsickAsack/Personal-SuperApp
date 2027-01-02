import { createBackups } from "./backup";
import { isTauri, notifyWrites, trackWrites } from "./db";
import { createEventsRepository } from "./events";
import { cleanFiles, scheduleCleanup } from "./fileCleanup";
import { createFilesRepository } from "./files";
import { createFoodRepository } from "./food";
import { createInboxRepository } from "./inbox";
import { shrinkImage } from "@/lib/shrinkImage";
import { createLedgerRepository } from "./ledger";
import { createNotesRepository } from "./notes";
import { createReviewsRepository } from "./reviews";
import { createProjectsRepository } from "./projects";
import { createSpacesRepository } from "./spaces";
import { createClock } from "./sync/clock";
import { createSync, type Sync } from "./sync/engine";

export async function openStorage() {
  const opened = isTauri()
    ? await (await import("./tauriDb")).openTauriDb()
    : await (await import("./browserDb")).openBrowserDb();
  const { db: raw, settled } = trackWrites(opened.db);
  const clock = createClock();
  const sync = createSync({ db: raw, files: opened.files, clock });
  // 다른 기기가 올린 파일은 열어 볼 때 이 기기에 없을 수 있다.
  const files = { ...opened.files, read: async (id: string) => (await opened.files.read(id)) ?? sync.fetchFile(id) };
  // 서버에 닿기를 기다리지 않고 화면을 먼저 띄운다.
  await sync.start();

  // 폰을 다시 켜거나 네트워크가 돌아오면 기다리던 연결은 끊겨 있을 수 있다. 기다리지 않고 바로 맞춘다.
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && sync.syncNow());
  window.addEventListener("online", () => sync.syncNow());

  const db = notifyWrites(raw, sync.localChange);
  const { now } = clock;
  const recheck = scheduleCleanup(async () => {
    const state = await sync.cleanup();
    if (!state) return false;
    await cleanFiles({ db, store: opened.files, now, server: state.server });
    return true;
  });
  // 다른 기기가 지운 표시를 했는데 여기서는 쓰고 있으면 곧 되돌린다.
  sync.onRemoteChange((changes) => changes.has("files") && recheck());
  /** 공간과 상관없이 하나뿐인 것 */
  const shared = {
    spaces: followingRemote(sync, ["spaces"], createSpacesRepository(db, now)),
    files: createFilesRepository(db, files, now, shrinkImage),
    food: followingRemote(sync, ["food_places", "food_visits", "food_photos"], createFoodRepository(db, now)),
    ledger: createLedgerRepository(db, now),
    reviews: followingRemote(sync, ["reviews", "review_photos"], createReviewsRepository(db, now)),
    /** 이 폰에서 읽은 결제 알림. 동기화하지 않으므로 동기화를 깨우지 않는 raw에 쓴다. */
    inbox: createInboxRepository(raw),
    sync,
    backups: createBackups({ db: raw, files: opened.files, readFile: files.read, clock, sync }),
    /** 진행 중인 쓰기가 모두 끝나면 이행된다. */
    settled,
  };
  return {
    ...shared,
    /** 한 공간만 보는 저장소. 화면은 이것만 받으므로 다른 공간의 내용을 실수로라도 읽을 수 없다. */
    openSpace: (spaceId: string) => ({
      ...shared,
      notes: followingRemote(sync, ["notes"], createNotesRepository(db, spaceId, now)),
      events: followingRemote(sync, ["calendars", "events", "event_exceptions"], createEventsRepository(db, spaceId, now)),
      projects: followingRemote(
        sync,
        ["projects", "project_groups", "project_statuses", "project_items", "project_columns", "project_values", "project_updates", "project_notes", "project_images", "notes"],
        createProjectsRepository(db, spaceId, now),
      ),
    }),
  };
}

/** 저장소의 subscribe가 다른 기기에서 온 변경도 알리게 한다. */
function followingRemote<T extends { subscribe(listener: () => void): () => void }>(sync: Sync, tables: string[], repository: T): T {
  return {
    ...repository,
    subscribe(listener: () => void) {
      const stops = [repository.subscribe(listener), sync.onRemoteChange((changes) => tables.some((t) => changes.has(t)) && listener())];
      return () => stops.forEach((stop) => stop());
    },
  };
}

export type Storage = Awaited<ReturnType<typeof openStorage>>;
/** 지금 공간의 저장소 */
export type Repositories = ReturnType<Storage["openSpace"]>;
