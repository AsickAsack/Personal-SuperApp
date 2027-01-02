import { generateKeyBetween } from "fractional-indexing";
import type { SqlDb } from "./db";
import { createLock, lockHint, opensLock } from "./lock";
import { extractText, normalizeText } from "./noteText";

/** 그룹(최상위) > 폴더 > 페이지. 그룹과 폴더에는 본문이 없다. */
export type NoteKind = "page" | "folder" | "group";

/** 담을 수 있는 곳인지. parent가 null이면 최상위 */
export const canContain = (parent: NoteKind | null, child: NoteKind) =>
  child === "group" ? parent === null : child === "folder" ? parent !== "page" : true;

/** 본문을 뺀 페이지 정보. 사이드바 트리와 목록에 쓴다. */
export interface NoteSummary {
  id: string;
  kind: NoteKind;
  parentId: string | null;
  sortKey: string;
  title: string;
  icon: string;
  /** '' | 'color:<태그 색>' | 'design:<기본 표지>' | 'file:<파일 주소>' */
  cover: string;
  fullWidth: boolean;
  /** 즐겨찾기 안의 순서. null이면 즐겨찾기가 아니다. */
  favoriteKey: string | null;
  /** 휴지통에 넣은 시각. 상위 페이지가 휴지통에 있으면 하위 페이지도 휴지통에 있는 것으로 본다. */
  trashedAt: number | null;
  /** 비밀번호를 건 그룹인지 */
  hasLock: boolean;
  /** 비밀번호를 걸었고 아직 풀지 않았는지. 이때 그룹 안의 것은 어떤 조회에도 나오지 않는다. */
  locked: boolean;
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
  kind: NoteKind;
  title: string;
  icon: string;
  editedAt: number;
  /** 본문에서 찾은 부분의 앞뒤. 제목에서만 찾았으면 본문 첫머리다. */
  snippet: string;
}

/** 한 공간의 메모. 다른 공간의 메모는 어떤 조회에도 나오지 않는다. */
export interface NotesRepository {
  /** 완전히 지운 것과 잠긴 그룹 안의 것을 뺀 모두(휴지통 포함). 순서는 sortKey. */
  list(): Promise<NoteSummary[]>;
  /** list()와, 잠겨서 빠진 것의 id */
  overview(): Promise<{ notes: NoteSummary[]; hidden: string[] }>;
  /** 잠긴 그룹 안에 있으면 undefined */
  get(id: string): Promise<Note | undefined>;
  create(init?: { kind?: NoteKind; cover?: string; title?: string; parentId?: string | null; icon?: string; content?: string }): Promise<Note>;
  /** 제목과 본문 저장 */
  save(id: string, title: string, content: string): Promise<void>;
  update(id: string, patch: Partial<Pick<NoteSummary, "title" | "icon" | "cover" | "fullWidth">>): Promise<void>;
  setFavorite(id: string, on: boolean): Promise<void>;
  /** beforeId 앞에 놓는다. 없으면 맨 끝. 자기 하위, 담을 수 없는 곳(canContain), 잠긴 그룹으로는 옮길 수 없다. */
  move(id: string, parentId: string | null, beforeId?: string | null): Promise<void>;
  /** 하위 페이지까지 통째로 다른 공간의 최상위로 옮긴다. */
  moveToSpace(id: string, spaceId: string): Promise<void>;
  /** 하위 페이지까지 복사하고 새 페이지를 돌려준다. 그룹은 복제하지 않는다. */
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
  /** 그룹에 비밀번호를 걸거나 바꾸고 복구 코드를 돌려준다. 복구 코드는 다시 볼 수 없다. 잠금은 풀린 채로 둔다. */
  setPassword(groupId: string, password: string, hint: string): Promise<string>;
  removePassword(groupId: string): Promise<void>;
  /** 비밀번호나 복구 코드로 푼다. 앱을 끄거나 lock을 부를 때까지 풀려 있다. */
  unlock(groupId: string, secret: string): Promise<boolean>;
  /** 다시 잠근다. 생략하면 풀어 둔 그룹 모두 */
  lock(groupId?: string): void;
  lockHint(groupId: string): Promise<string>;
  /** 이것을 가리고 있는 잠긴 그룹 */
  lockedGroupOf(id: string): Promise<string | undefined>;
  /** 쓰기가 끝나거나 잠금이 바뀔 때마다 불린다. 해제 함수를 돌려준다. */
  subscribe(listener: () => void): () => void;
}

const SUMMARY = `id, kind, lock, parent_id AS parentId, sort_key AS sortKey, title, icon, cover, full_width AS fullWidth,
  favorite_key AS favoriteKey, trashed_at AS trashedAt, created_at AS createdAt, edited_at AS editedAt, updated_at AS updatedAt`;

/** 휴지통에 있거나 휴지통에 있는 페이지 아래에 있는 것 */
const TRASHED = `WITH RECURSIVE hidden(id) AS (
  SELECT id FROM notes WHERE trashed_at IS NOT NULL AND deleted = 0
  UNION SELECT n.id FROM notes n JOIN hidden h ON n.parent_id = h.id)`;

/** 휴지통에 있거나 잠긴 그룹 안에 있는 것. open은 풀어 둔 그룹 id의 JSON 배열을 담은 매개변수 */
const hiddenCte = (open: string) => `WITH RECURSIVE hidden(id) AS (
  SELECT id FROM notes WHERE deleted = 0 AND (trashed_at IS NOT NULL
    OR parent_id IN (SELECT id FROM notes WHERE lock <> '' AND id NOT IN (SELECT value FROM json_each(${open}))))
  UNION SELECT n.id FROM notes n JOIN hidden h ON n.parent_id = h.id)`;

/** 이 공간에 속한 메모. 메모의 공간은 최상위 행만 알고 있어 note_spaces 보기로 찾는다. */
const inSpace = (param: string) => `id IN (SELECT id FROM note_spaces WHERE space_id = ${param})`;

const likeTerm = (term: string) => `%${term.replace(/[\\%_]/g, "\\$&")}%`;

export function createNotesRepository(db: SqlDb, spaceId: string, now: () => number = Date.now): NotesRepository {
  const listeners = new Set<() => void>();
  const write = async (sql: string, params: unknown[]) => {
    await db.execute(sql, params);
    notify();
  };

  /** 이번 실행에서 비밀번호로 푼 그룹. 저장하지 않으므로 앱을 다시 켜면 잠긴다. */
  const unlocked = new Set<string>();
  const unlockedJson = () => JSON.stringify([...unlocked]);
  const notify = () => listeners.forEach((l) => l());

  type Row<T> = Omit<T, "hasLock" | "locked"> & { lock: string };
  const fromRow = <T extends NoteSummary>({ lock, ...row }: Row<T>) =>
    ({ ...row, fullWidth: Boolean(row.fullWidth), hasLock: lock !== "", locked: lock !== "" && !unlocked.has(row.id) }) as unknown as T;

  /** 잠긴 것까지 모두. 저장소 안에서만 쓴다. */
  const all = async () =>
    (await db.select<Row<NoteSummary>>(`SELECT ${SUMMARY} FROM notes WHERE deleted = 0 AND ${inSpace("$1")} ORDER BY sort_key, id`, [spaceId])).map((r) => fromRow<NoteSummary>(r));
  const read = async (id: string) => {
    const rows = await db.select<Row<Note>>(`SELECT ${SUMMARY}, content FROM notes WHERE id = $1 AND deleted = 0 AND ${inSpace("$2")}`, [id, spaceId]);
    return rows[0] && fromRow<Note>(rows[0]);
  };

  const overview = async () => {
    const rows = await all();
    const byParent = new Map<string, string[]>();
    for (const n of rows) if (n.parentId) byParent.set(n.parentId, [...(byParent.get(n.parentId) ?? []), n.id]);
    const hidden = new Set<string>();
    const hide = (parent: string) => byParent.get(parent)?.forEach((id) => !hidden.has(id) && (hidden.add(id), hide(id)));
    rows.filter((n) => n.locked).forEach((n) => hide(n.id));
    return { notes: rows.filter((n) => !hidden.has(n.id)), hidden: [...hidden] };
  };

  const lockedGroupOf = async (id: string) => {
    const rows = await db.select<{ id: string }>(
      `WITH RECURSIVE up(id) AS (
         SELECT parent_id FROM notes WHERE id = $1 UNION SELECT n.parent_id FROM notes n JOIN up ON n.id = up.id)
       SELECT id FROM notes WHERE deleted = 0 AND lock <> '' AND id IN (SELECT id FROM up) AND ${inSpace("$2")}`,
      [id, spaceId],
    );
    return rows.find((r) => !unlocked.has(r.id))?.id;
  };
  const get = async (id: string) => ((await lockedGroupOf(id)) ? undefined : read(id));

  const readLock = async (id: string) => {
    const [row] = await db.select<{ lock: string }>("SELECT lock FROM notes WHERE id = $1 AND deleted = 0", [id]);
    return row?.lock || undefined;
  };

  const siblings = (parentId: string | null, space = spaceId) =>
    db.select<{ id: string; sortKey: string }>(
      `SELECT id, sort_key AS sortKey FROM notes WHERE deleted = 0 AND parent_id IS $1 AND (parent_id IS NOT NULL OR ${inSpace("$2")}) ORDER BY sort_key, id`,
      [parentId, space],
    );
  /** space_id 열에 적을 값. 하위 페이지는 상위를 따라가므로 비워 둔다. */
  const spaceUnder = (parentId: string | null) => (parentId ? null : spaceId);

  /** 두 기기에서 같은 순서 값이 나올 수 있으므로 같은 값이 이어지면 건너뛴다. */
  const keyBefore = (rows: { id: string; sortKey: string }[], beforeId?: string | null) => {
    const at = beforeId ? rows.findIndex((r) => r.id === beforeId) : -1;
    if (at < 0) return generateKeyBetween(rows.at(-1)?.sortKey ?? null, null);
    const upper = rows[at].sortKey;
    return generateKeyBetween(rows.slice(0, at).filter((r) => r.sortKey < upper).at(-1)?.sortKey ?? null, upper);
  };

  const insert = async (note: Note) =>
    write(
      `INSERT INTO notes (id, kind, parent_id, sort_key, title, icon, cover, full_width, content, search_text, created_at, edited_at, updated_at, space_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        note.id, note.kind, note.parentId, note.sortKey, note.title, note.icon, note.cover, note.fullWidth ? 1 : 0,
        note.content, normalizeText(extractText(note.content)), note.createdAt, note.editedAt, note.updatedAt, spaceUnder(note.parentId),
      ],
    );

  const create: NotesRepository["create"] = async ({ kind = "page", cover = "", title = "", parentId = null, icon = "", content = "[]" } = {}) => {
    const at = now();
    const note: Note = {
      id: crypto.randomUUID(), kind, parentId, sortKey: keyBefore(await siblings(parentId)), title: title.normalize("NFC"), icon, cover,
      fullWidth: false, hasLock: false, locked: false, favoriteKey: null, trashedAt: null, createdAt: at, editedAt: at, updatedAt: at, content,
    };
    await insert(note);
    return note;
  };

  return {
    list: async () => (await overview()).notes,
    overview,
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
      const byId = new Map((await all()).map((n) => [n.id, n]));
      const moved = byId.get(id);
      if (parentId && !byId.has(parentId)) throw new Error("옮길 곳을 찾을 수 없습니다.");
      if (moved && !canContain(parentId ? (byId.get(parentId)?.kind ?? "page") : null, moved.kind)) throw new Error("여기로는 옮길 수 없습니다.");
      if (parentId && (byId.get(parentId)?.locked || (await lockedGroupOf(parentId)))) throw new Error("잠긴 그룹으로는 옮길 수 없습니다.");
      // 두 기기가 따로 서로의 안으로 옮기면 부모가 돌고 돈다. 이미 지나온 곳에서 멈춘다.
      const seen = new Set<string>();
      for (let p: string | null | undefined = parentId; p && !seen.has(p); p = byId.get(p)?.parentId) {
        seen.add(p);
        if (p === id) throw new Error("자기 하위 페이지로는 옮길 수 없습니다.");
      }
      const key = keyBefore((await siblings(parentId)).filter((r) => r.id !== id), beforeId);
      await write("UPDATE notes SET parent_id = $1, sort_key = $2, updated_at = $3, space_id = $4 WHERE id = $5 AND deleted = 0", [
        parentId, key, now(), spaceUnder(parentId), id,
      ]);
    },
    async moveToSpace(id, target) {
      await write("UPDATE notes SET parent_id = NULL, space_id = $1, sort_key = $2, updated_at = $3 WHERE id = $4 AND deleted = 0", [
        target, keyBefore(await siblings(null, target)), now(), id,
      ]);
    },
    async duplicate(id) {
      const { notes: visible } = await overview();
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
        for (const child of visible.filter((n) => n.parentId === sourceId && n.trashedAt === null)) {
          const copied = await copy(child.id, note.id, false);
          note.content = note.content.replaceAll(child.id, copied.id);
        }
        await insert(note);
        return note;
      };
      const source = visible.find((n) => n.id === id);
      if (source?.kind === "group") throw new Error("그룹은 복제할 수 없습니다.");
      return copy(id, source?.parentId ?? null, true);
    },
    async trash(id) {
      const at = now();
      await write("UPDATE notes SET trashed_at = $1, updated_at = $2 WHERE id = $3 AND deleted = 0", [at, at, id]);
    },
    async restore(id) {
      // 상위 페이지가 없어졌거나 아직 휴지통에 있으면 최상위로 되살린다.
      const [parent] = await db.select<{ id: string }>(
        `${TRASHED} SELECT p.id FROM notes n JOIN notes p ON p.id = n.parent_id
         WHERE n.id = $1 AND p.deleted = 0 AND p.id NOT IN (SELECT id FROM hidden)`,
        [id],
      );
      const parentId = parent?.id ?? null;
      await write("UPDATE notes SET trashed_at = NULL, updated_at = $1, parent_id = $2, space_id = $3 WHERE id = $4 AND deleted = 0", [
        now(), parentId, spaceUnder(parentId), id,
      ]);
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
      const params: unknown[] = [unlockedJson(), spaceId];
      const where = terms.map((term) => {
        const p = `$${params.push(likeTerm(term))}`;
        return `(lower(n.title) LIKE ${p} ESCAPE '\\' OR n.search_text LIKE ${p} ESCAPE '\\')`;
      });
      const title = `$${params.push(likeTerm(terms.join(" ")))}`;
      const first = `$${params.push(terms[0])}`;
      const max = `$${params.push(limit)}`;
      const rows = await db.select<SearchHit>(
        `${hiddenCte("$1")}
         SELECT n.id, n.kind, n.title, n.icon, n.edited_at AS editedAt,
           substr(n.search_text, max(1, instr(n.search_text, ${first}) - 24), 140) AS snippet
         FROM notes n
         WHERE n.deleted = 0 AND n.id NOT IN (SELECT id FROM hidden) AND n.${inSpace("$2")} AND ${where.join(" AND ")}
         ORDER BY (lower(n.title) LIKE ${title} ESCAPE '\\') DESC, n.edited_at DESC
         LIMIT ${max}`,
        params,
      );
      return rows.map((r) => ({ ...r, snippet: r.snippet.replace(/\s+/g, " ").trim() }));
    },
    async backlinks(id) {
      const rows = await db.select<Row<NoteSummary>>(
        `${hiddenCte("$3")}
         SELECT ${SUMMARY} FROM notes
         WHERE deleted = 0 AND id <> $1 AND id NOT IN (SELECT id FROM hidden) AND ${inSpace("$4")} AND content LIKE $2
         ORDER BY edited_at DESC`,
        [id, `%"type":"pageLink"%"pageId":"${id}"%`, unlockedJson(), spaceId],
      );
      return rows.map((r) => fromRow<NoteSummary>(r));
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
    async setPassword(groupId, password, hint) {
      const group = await read(groupId);
      if (group?.kind !== "group") throw new Error("비밀번호는 그룹에만 걸 수 있습니다.");
      if (group.locked) throw new Error("먼저 잠금을 풀어 주세요.");
      const { stored, recoveryCode } = await createLock(password, hint);
      // 예전에는 링크한 페이지의 제목도 검색용 글자에 넣었다. 잠긴 메모의 제목이 다른 메모의 검색 결과로 보이지 않도록 다시 만든다.
      const linking = await db.select<{ id: string; content: string }>(`SELECT id, content FROM notes WHERE content LIKE '%"type":"pageLink"%'`);
      for (const n of linking) await db.execute("UPDATE notes SET search_text = $1 WHERE id = $2", [normalizeText(extractText(n.content)), n.id]);
      unlocked.add(groupId);
      await write("UPDATE notes SET lock = $1, updated_at = $2 WHERE id = $3 AND deleted = 0", [stored, now(), groupId]);
      return recoveryCode;
    },
    async removePassword(groupId) {
      if ((await read(groupId))?.locked) throw new Error("먼저 잠금을 풀어 주세요.");
      await write("UPDATE notes SET lock = '', updated_at = $1 WHERE id = $2 AND deleted = 0", [now(), groupId]);
      unlocked.delete(groupId);
    },
    async unlock(groupId, secret) {
      const stored = await readLock(groupId);
      if (stored && !(await opensLock(stored, secret))) return false;
      unlocked.add(groupId);
      notify();
      return true;
    },
    lock(groupId) {
      if (groupId ? !unlocked.delete(groupId) : unlocked.size === 0) return;
      if (!groupId) unlocked.clear();
      notify();
    },
    async lockHint(groupId) {
      const stored = await readLock(groupId);
      return stored ? lockHint(stored) : "";
    },
    lockedGroupOf,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
