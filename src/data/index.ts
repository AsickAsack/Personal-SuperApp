import { isTauri } from "./db";
import { createFilesRepository } from "./files";
import { createNotesRepository } from "./notes";

export async function openRepositories() {
  const { db, files } = isTauri()
    ? await (await import("./tauriDb")).openTauriDb()
    : await (await import("./browserDb")).openBrowserDb();
  return {
    notes: createNotesRepository(db),
    files: createFilesRepository(db, files),
  };
}

export type Repositories = Awaited<ReturnType<typeof openRepositories>>;
