import { isTauri } from "./db";
import { createFilesRepository } from "./files";
import { createLedgerRepository } from "./ledger";
import { createNotesRepository } from "./notes";

export async function openRepositories() {
  const { db, files } = isTauri()
    ? await (await import("./tauriDb")).openTauriDb()
    : await (await import("./browserDb")).openBrowserDb();
  return {
    notes: createNotesRepository(db),
    files: createFilesRepository(db, files),
    ledger: createLedgerRepository(db),
  };
}

export type Repositories = Awaited<ReturnType<typeof openRepositories>>;
