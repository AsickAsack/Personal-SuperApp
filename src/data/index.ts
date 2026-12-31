import { isTauri } from "./db";
import { createLedgerRepository } from "./ledger";
import { createNotesRepository } from "./notes";

export async function openRepositories() {
  const db = isTauri()
    ? await (await import("./tauriDb")).openTauriDb()
    : await (await import("./browserDb")).openBrowserDb();
  return { notes: createNotesRepository(db), ledger: createLedgerRepository(db) };
}

export type Repositories = Awaited<ReturnType<typeof openRepositories>>;
