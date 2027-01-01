import { isTauri, trackWrites } from "./db";
import { createEventsRepository } from "./events";
import { createFilesRepository } from "./files";
import { createLedgerRepository } from "./ledger";
import { createNotesRepository } from "./notes";
import { createProjectsRepository } from "./projects";
import { createSpacesRepository } from "./spaces";

export async function openStorage() {
  const opened = isTauri()
    ? await (await import("./tauriDb")).openTauriDb()
    : await (await import("./browserDb")).openBrowserDb();
  const { db, settled } = trackWrites(opened.db);
  /** 공간과 상관없이 하나뿐인 것 */
  const shared = {
    spaces: createSpacesRepository(db),
    files: createFilesRepository(db, opened.files),
    ledger: createLedgerRepository(db),
    /** 진행 중인 쓰기가 모두 끝나면 이행된다. */
    settled,
  };
  return {
    ...shared,
    /** 한 공간만 보는 저장소. 화면은 이것만 받으므로 다른 공간의 내용을 실수로라도 읽을 수 없다. */
    openSpace: (spaceId: string) => ({
      ...shared,
      notes: createNotesRepository(db, spaceId),
      events: createEventsRepository(db, spaceId),
      projects: createProjectsRepository(db, spaceId),
    }),
  };
}

export type Storage = Awaited<ReturnType<typeof openStorage>>;
/** 지금 공간의 저장소 */
export type Repositories = ReturnType<Storage["openSpace"]>;
