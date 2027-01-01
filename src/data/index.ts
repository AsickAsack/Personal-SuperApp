import { isTauri } from "./db";
import { createEventsRepository } from "./events";
import { createFilesRepository } from "./files";
import { createLedgerRepository } from "./ledger";
import { createNotesRepository } from "./notes";
import { createProjectsRepository } from "./projects";

export async function openRepositories() {
  const { db, files } = isTauri()
    ? await (await import("./tauriDb")).openTauriDb()
    : await (await import("./browserDb")).openBrowserDb();
  return {
    notes: createNotesRepository(db),
    events: createEventsRepository(db),
    projects: createProjectsRepository(db),
    files: createFilesRepository(db, files),
    ledger: createLedgerRepository(db),
  };
}

export type Repositories = Awaited<ReturnType<typeof openRepositories>>;
