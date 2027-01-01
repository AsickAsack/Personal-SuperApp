import { isTauri, trackWrites } from "./db";
import { createEventsRepository } from "./events";
import { createFilesRepository } from "./files";
import { createLedgerRepository } from "./ledger";
import { createNotesRepository } from "./notes";
import { createProjectsRepository } from "./projects";

export async function openRepositories() {
  const opened = isTauri()
    ? await (await import("./tauriDb")).openTauriDb()
    : await (await import("./browserDb")).openBrowserDb();
  const { db, settled } = trackWrites(opened.db);
  return {
    notes: createNotesRepository(db),
    events: createEventsRepository(db),
    projects: createProjectsRepository(db),
    files: createFilesRepository(db, opened.files),
    ledger: createLedgerRepository(db),
    /** 진행 중인 쓰기가 모두 끝나면 이행된다. */
    settled,
  };
}

export type Repositories = Awaited<ReturnType<typeof openRepositories>>;
