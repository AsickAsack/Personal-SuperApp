import type { SqlDb } from "./db";

export interface NoteSummary {
  id: string;
  title: string;
  updatedAt: number;
}

export interface Note extends NoteSummary {
  /** BlockNote 블록 배열의 JSON 문자열 */
  content: string;
}

export interface NotesRepository {
  list(): Promise<NoteSummary[]>;
  get(id: string): Promise<Note | undefined>;
  create(): Promise<Note>;
  save(id: string, title: string, content: string): Promise<NoteSummary>;
  remove(id: string): Promise<void>;
}

export function createNotesRepository(db: SqlDb, now: () => number = Date.now): NotesRepository {
  return {
    list: () =>
      db.select(
        "SELECT id, title, updated_at AS updatedAt FROM notes WHERE deleted = 0 ORDER BY updated_at DESC, id",
      ),
    async get(id) {
      const rows = await db.select<Note>(
        "SELECT id, title, content, updated_at AS updatedAt FROM notes WHERE id = $1 AND deleted = 0",
        [id],
      );
      return rows[0];
    },
    async create() {
      const note: Note = { id: crypto.randomUUID(), title: "", content: "[]", updatedAt: now() };
      await db.execute(
        "INSERT INTO notes (id, title, content, created_at, updated_at) VALUES ($1, $2, $3, $4, $5)",
        [note.id, note.title, note.content, note.updatedAt, note.updatedAt],
      );
      return note;
    },
    async save(id, title, content) {
      const updatedAt = now();
      await db.execute(
        "UPDATE notes SET title = $1, content = $2, updated_at = $3 WHERE id = $4 AND deleted = 0",
        [title, content, updatedAt, id],
      );
      return { id, title, updatedAt };
    },
    async remove(id) {
      await db.execute("UPDATE notes SET deleted = 1, updated_at = $1 WHERE id = $2", [now(), id]);
    },
  };
}
