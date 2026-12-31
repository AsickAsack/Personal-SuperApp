import { isTauri } from "./db";
import { createEventsRepository } from "./events";
import { createNotesRepository } from "./notes";
import { createProjectsRepository } from "./projects";

export async function openRepositories() {
  const db = isTauri()
    ? await (await import("./tauriDb")).openTauriDb()
    : await (await import("./browserDb")).openBrowserDb();
  return {
    notes: createNotesRepository(db),
    events: createEventsRepository(db),
    projects: createProjectsRepository(db),
  };
}

export type Repositories = Awaited<ReturnType<typeof openRepositories>>;
