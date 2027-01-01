import { generateKeyBetween } from "fractional-indexing";
import type { SqlDb } from "./db";
import { extractText, normalizeText } from "./noteText";

/** 본문을 뺀 페이지 정보. 사이드바 트리와 목록에 쓴다. */
export interface NoteSummary {
  id: string;
  parentId: string | null;
  sortKey: string;
  title: string;
  icon: string;
  /** '' | 'color:<태그 색>' | 'file:<파일 id>' */
  cover: string;
  fullWidth: boolean;
  /** 즐겨찾기 안의 순서. null이면 즐겨찾기가 아니다. */
  favoriteKey: string | null;
  /** 휴지통에 넣은 시각. 상위 페이지가 휴지통에 있으면 하위 페이지도 휴지통에 있는 것으로 본다. */
  trashedAt: number | null;
  createdAt: number;
  /** 제목이나 본문을 마지막으로 고친 시각 */
  editedAt: number;
  updatedAt: number;
}

export interface Note extends NoteSummary {
  /** BlockNote 블록 배열의 JSON 문자열 */
  content: string;
}

export interface NoteVersion {
  id: string;
  title: string;
  reason: "auto" | "restore" | "conflict";
  createdAt: number;
}

export interface SearchHit {
  id: string;
  title: string;
  icon: string;
  editedAt: number;
  /** 본문에서 찾은 부분의 앞뒤. 제목에서만 찾았으면 본문 첫머리다. */
  snippet: string;
}

export interface NotesRepository {
  /** 완전히 지운 것을 뺀 모든 페이지(휴지통 포함). 순서는 sortKey. */
  list(): Promise<NoteSummary[]>;
  get(id: string): Promise<Note | undefined>;
  create(init?: { title?: string; parentId?: string | null; icon?: string; content?: string }): Promise<Note>;
  /** 제목과 본문 저장 */
  save(id: string, title: string, content: string): Promise<void>;
  update(id: string, patch: Partial<Pick<NoteSummary, "title" | "icon" | "cover" | "fullWidth">>): Promise<void>;
  setFavorite(id: string, on: boolean): Promise<void>;
  /** beforeId 앞에 놓는다. 없으면 맨 끝. 자기 하위로는 옮길 수 없다. */
  move(id: string, parentId: string | null, beforeId?: string | null): Promise<void>;
  /** 하위 페이지까지 복사하고 새 페이지를 돌려준다. */
  duplicate(id: string): Promise<Note>;
  trash(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  /** 하위 페이지까지 완전히 지운다(삭제 표시). */
  remove(id: string): Promise<void>;
  /** 제목과 본문을 찾는다. 두 글자 한글도 되고, 띄어 쓴 단어는 모두 들어 있어야 한다. */
  search(query: string, limit?: number): Promise<SearchHit[]>;
  /** 이 페이지를 본문에서 언급한 페이지 */
  backlinks(id: string): Promise<NoteSummary[]>;
  /** 지금 저장된 내용을 이전 버전으로 남긴다. 비었거나 이미 남긴 내용이면 아무 일도 하지 않는다. */
  snapshot(id: string, reason: NoteVersion["reason"]): Promise<void>;
  versions(id: string): Promise<NoteVersion[]>;
  versionContent(versionId: string): Promise<{ title: string; content: string } | undefined>;
  /** 쓰기가 끝날 때마다 불린다. 해제 함수를 돌려준다. */
  subscribe(listener: () => void): () => void;
}

const SUMMARY = `id, parent_id AS parentId, sort_key AS sortKey, title, icon, cover, full_width AS fullWidth,
  favorite_key AS favoriteKey, trashed_at AS trashedAt, created_at AS createdAt, edited_at AS editedAt, updated_at AS updatedAt`;

/** 휴지통에 있거나 휴지통에 있는 페이지 아래에 있는 것 */
const TRASHED = `WITH RECURSIVE hidden(id) AS (
  SELECT id FROM notes WHERE trashed_at IS NOT NULL AND deleted = 0
  UNION SELECT n.id FROM notes n JOIN hidden h ON n.parent_id = h.id)`;

const fromRow = <T extends NoteSummary>(row: T): T => ({ ...row, fullWidth: Boolean(row.fullWidth) });
const likeTerm = (term: string) => `%${term.replace(/[\\%_]/g, "\\$&")}%`;

export function createNotesRepository(db: SqlDb, now: () => number = Date.now): NotesRepository {
  const listeners = new Set<() => void>();
  const write = async (sql: string, params: unknown[]) => {
    await db.execute(sql, params);
    listeners.forEach((l) => l());
  };

  const list = async () =>
    (await db.select<NoteSummary>(`SELECT ${SUMMARY} FROM notes WHERE deleted = 0 ORDER BY sort_key, id`)).map(fromRow);

  const get = async (id: string) => {
    const rows = await db.select<Note>(`SELECT ${SUMMARY}, content FROM notes WHERE id = $1 AND deleted = 0`, [id]);
    return rows[0] && fromRow(rows[0]);
  };

  const siblings = (parentId: string | null) =>
    db.select<{ id: string; sortKey: string }>(
      "SELECT id, sort_key AS sortKey FROM notes WHERE deleted = 0 AND parent_id IS $1 ORDER BY sort_key, id",
      [parentId],
    );

  /** 두 기기에서 같은 순서 값이 나올 수 있으므로 같은 값이 이어지면 건너뛴다. */
  const keyBefore = (rows: { id: string; sortKey: string }[], beforeId?: string | null) => {
    const at = beforeId ? rows.findIndex((r) => r.id === beforeId) : -1;
    if (at < 0) return generateKeyBetween(rows.at(-1)?.sortKey ?? null, null);
    const upper = rows[at].sortKey;
    return generateKeyBetween(rows.slice(0, at).filter((r) => r.sortKey < upper).at(-1)?.sortKey ?? null, upper);
  };

  const insert = async (note: Note) =>
    write(
      `INSERT INTO notes (id, parent_id, sort_key, title, icon, cover, full_width, content, search_text, created_at, edited_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        note.id, note.parentId, note.sortKey, note.title, note.icon, note.cover, note.fullWidth ? 1 : 0,
        note.content, normalizeText(extractText(note.content)), note.createdAt, note.editedAt, note.updatedAt,
      ],
    );

  const create: NotesRepository["create"] = async ({ title = "", parentId = null, icon = "", content = "[]" } = {}) => {
    const at = now();
    const note: Note = {
      id: crypto.randomUUID(), parentId, sortKey: keyBefore(await siblings(parentId)), title: title.normalize("NFC"), icon, cover: "",
      fullWidth: false, favoriteKey: null, trashedAt: null, createdAt: at, editedAt: at, updatedAt: at, content,
    };
    await insert(note);
    return note;
  };

  return {
    list,
    get,
    create,
    async save(id, title, content) {
      const at = now();
      await write(
        "UPDATE notes SET title = $1, content = $2, search_text = $3, edited_at = $4, updated_at = $5 WHERE id = $6 AND deleted = 0",
        [title.normalize("NFC"), content, normalizeText(extractText(content)), at, at, id],
      );
    },
    async update(id, patch) {
      const sets: string[] = [];
      const params: unknown[] = [];
      const set = (column: string, value: unknown) => sets.push(`${column} = $${params.push(value)}`);
      const at = now();
      if (patch.title !== undefined) {
        set("title", patch.title.normalize("NFC"));
        set("edited_at", at);
      }
      if (patch.icon !== undefined) set("icon", patch.icon);
      if (patch.cover !== undefined) set("cover", patch.cover);
      if (patch.fullWidth !== undefined) set("full_width", patch.fullWidth ? 1 : 0);
      if (sets.length === 0) return;
      set("updated_at", at);
      await write(`UPDATE notes SET ${sets.join(", ")} WHERE id = $${params.push(id)} AND deleted = 0`, params);
    },
    async setFavorite(id, on) {
      const [last] = await db.select<{ key: string | null }>("SELECT max(favorite_key) AS key FROM notes WHERE deleted = 0");
      await write("UPDATE notes SET favorite_key = $1, updated_at = $2 WHERE id = $3 AND deleted = 0", [
        on ? generateKeyBetween(last?.key ?? null, null) : null, now(), id,
      ]);
    },
    async move(id, parentId, beforeId) {
      if (id === beforeId) return;
      const parents = new Map((await list()).map((n) => [n.id, n.parentId]));
      for (let p: string | null | undefined = parentId; p; p = parents.get(p)) {
        if (p === id) throw new Error("자기 하위 페이지로는 옮길 수 없습니다.");
      }
      const key = keyBefore((await siblings(parentId)).filter((r) => r.id !== id), beforeId);
      await write("UPDATE notes SET parent_id = $1, sort_key = $2, updated_at = $3 WHERE id = $4 AND deleted = 0", [
        parentId, key, now(), id,
      ]);
    },
    async duplicate(id) {
      const all = await list();
      const copy = async (sourceId: string, parentId: string | null, root: boolean): Promise<Note> => {
        const source = await get(sourceId);
        if (!source) throw new Error("페이지를 찾을 수 없습니다.");
        const rows = root ? await siblings(parentId) : [];
        const next = rows[rows.findIndex((r) => r.id === sourceId) + 1]?.id;
        const at = now();
        const note: Note = {
          ...source, id: crypto.randomUUID(), parentId, favoriteKey: null, trashedAt: null,
          title: root ? `${source.title || "제목 없음"} 사본` : source.title,
          sortKey: root ? keyBefore(rows, next) : source.sortKey,
          createdAt: at, editedAt: at, updatedAt: at,
        };
        // 본문의 하위 페이지 블록이 사본을 가리키도록 자식을 먼저 복사하고 ID를 바꾼다.
        for (const child of all.filter((n) => n.parentId === sourceId && n.trashedAt === null)) {
          const copied = await copy(child.id, note.id, false);
          note.content = note.content.replaceAll(child.id, copied.id);
        }
        await insert(note);
        return note;
      };
      const source = all.find((n) => n.id === id);
      return copy(id, source?.parentId ?? null, true);
    },
    async trash(id) {
      const at = now();
      await write("UPDATE notes SET trashed_at = $1, updated_at = $2 WHERE id = $3 AND deleted = 0", [at, at, id]);
    },
    async restore(id) {
      // 상위 페이지가 없어졌거나 아직 휴지통에 있으면 최상위로 되살린다.
      await write(
        `UPDATE notes SET trashed_at = NULL, updated_at = $1, parent_id = CASE WHEN parent_id IN (
           ${TRASHED} SELECT id FROM notes WHERE deleted = 0 AND id NOT IN (SELECT id FROM hidden)) THEN parent_id END
         WHERE id = $2 AND deleted = 0`,
        [now(), id],
      );
    },
    async remove(id) {
      await write(
        `UPDATE notes SET deleted = 1, updated_at = $1 WHERE deleted = 0 AND id IN (
           WITH RECURSIVE sub(id) AS (SELECT $2 UNION SELECT n.id FROM notes n JOIN sub s ON n.parent_id = s.id)
           SELECT id FROM sub)`,
        [now(), id],
      );
    },
    async search(query, limit = 50) {
      const terms = normalizeText(query).split(/\s+/).filter(Boolean);
      if (terms.length === 0) return [];
      // FTS5 trigram은 세 글자부터 찾으므로 쓰지 않는다. 한 사람 분량은 LIKE로 충분히 빠르다.
      const params: unknown[] = [];
      const where = terms.map((term) => {
        const p = `$${params.push(likeTerm(term))}`;
        return `(lower(n.title) LIKE ${p} ESCAPE '\\' OR n.search_text LIKE ${p} ESCAPE '\\')`;
      });
      const title = `$${params.push(likeTerm(terms.join(" ")))}`;
      const first = `$${params.push(terms[0])}`;
      const max = `$${params.push(limit)}`;
      const rows = await db.select<SearchHit>(
        `${TRASHED}
         SELECT n.id, n.title, n.icon, n.edited_at AS editedAt,
           substr(n.search_text, max(1, instr(n.search_text, ${first}) - 24), 140) AS snippet
         FROM notes n
         WHERE n.deleted = 0 AND n.id NOT IN (SELECT id FROM hidden) AND ${where.join(" AND ")}
         ORDER BY (lower(n.title) LIKE ${title} ESCAPE '\\') DESC, n.edited_at DESC
         LIMIT ${max}`,
        params,
      );
      return rows.map((r) => ({ ...r, snippet: r.snippet.replace(/\s+/g, " ").trim() }));
    },
    async backlinks(id) {
      const rows = await db.select<NoteSummary>(
        `${TRASHED}
         SELECT ${SUMMARY} FROM notes
         WHERE deleted = 0 AND id <> $1 AND id NOT IN (SELECT id FROM hidden) AND content LIKE $2
         ORDER BY edited_at DESC`,
        [id, `%"type":"pageLink"%"pageId":"${id}"%`],
      );
      return rows.map(fromRow);
    },
    async snapshot(id, reason) {
      await db.execute(
        `INSERT INTO note_versions (id, note_id, title, content, reason, created_at, updated_at)
         SELECT $1, id, title, content, $2, edited_at, $3 FROM notes AS n
         WHERE id = $4 AND deleted = 0 AND content <> '[]'
           AND NOT EXISTS (SELECT 1 FROM note_versions v WHERE v.note_id = n.id AND v.created_at = n.edited_at AND v.deleted = 0)`,
        [crypto.randomUUID(), reason, now(), id],
      );
      // 자동 저장분은 메모마다 최근 100개만 둔다.
      await db.execute(
        `UPDATE note_versions SET deleted = 1, content = '', updated_at = $1 WHERE deleted = 0 AND reason = 'auto' AND note_id = $2
           AND id NOT IN (SELECT id FROM note_versions WHERE note_id = $2 AND reason = 'auto' AND deleted = 0 ORDER BY created_at DESC LIMIT 100)`,
        [now(), id],
      );
    },
    versions: (id) =>
      db.select(
        "SELECT id, title, reason, created_at AS createdAt FROM note_versions WHERE note_id = $1 AND deleted = 0 ORDER BY created_at DESC, updated_at DESC",
        [id],
      ),
    async versionContent(versionId) {
      const rows = await db.select<{ title: string; content: string }>(
        "SELECT title, content FROM note_versions WHERE id = $1 AND deleted = 0",
        [versionId],
      );
      return rows[0];
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
