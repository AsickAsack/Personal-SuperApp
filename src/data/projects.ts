import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import type { TagColor } from "@/lib/tagColors";
import { uuidFrom } from "@/lib/uuid";
import type { SqlDb, Statement } from "./db";
import type { Day } from "@/lib/dates";

export interface Project {
  id: string;
  name: string;
  description: string;
  color: TagColor;
  archived: boolean;
  sortKey: string;
}
export interface ProjectSummary extends Project {
  total: number;
  done: number;
  overdue: number;
  updatedAt: number;
}
export interface ProjectGroup {
  id: string;
  name: string;
  color: TagColor;
  sortKey: string;
}
export interface ProjectStatus extends ProjectGroup {
  isDone: boolean;
}
export type Priority = 0 | 1 | 2 | 3 | 4;
export interface ProjectItem {
  id: string;
  /** 하위 작업은 맨 위 작업의 묶음을 따른다. */
  groupId: string;
  /** 상위 작업. 몇 단계든 이어질 수 있다. */
  parentId: string | null;
  title: string;
  description: string;
  statusId: string | null;
  priority: Priority;
  startDate: Day | null;
  dueDate: Day | null;
  sortKey: string;
  createdAt: number;
  updatedAt: number;
}
export type ColumnType = "text" | "number" | "select" | "date" | "checkbox" | "link";
export interface SelectOption {
  id: string;
  name: string;
  color: TagColor;
}
export interface ProjectColumn {
  id: string;
  type: ColumnType;
  name: string;
  options: SelectOption[];
  sortKey: string;
}
export interface ProjectNoteLink {
  id: string;
  /** null이면 프로젝트 전체에 연결한 문서 */
  itemId: string | null;
  noteId: string;
}
export interface ProjectImage {
  id: string;
  /** FilesRepository의 주소 */
  file: string;
}
export interface ItemUpdate {
  id: string;
  body: string;
  images: ProjectImage[];
  createdAt: number;
}
export interface ProjectData {
  project: Project;
  groups: ProjectGroup[];
  statuses: ProjectStatus[];
  columns: ProjectColumn[];
  items: ProjectItem[];
  /** `${itemId}:${columnId}` → 값 */
  values: Record<string, string>;
  notes: ProjectNoteLink[];
}
/** 여러 프로젝트에서 모은 작업 */
export interface ProjectTask extends ProjectItem {
  projectId: string;
  projectName: string;
  projectColor: TagColor;
  statusName: string | null;
  statusColor: TagColor | null;
}

const TABLES = {
  group: { table: "project_groups", fields: { name: "name", color: "color", sortKey: "sort_key" } },
  status: { table: "project_statuses", fields: { name: "name", color: "color", isDone: "is_done", sortKey: "sort_key" } },
  column: { table: "project_columns", fields: { type: "type", name: "name", options: "options", sortKey: "sort_key" } },
  item: {
    table: "project_items",
    fields: {
      groupId: "group_id",
      parentId: "parent_id",
      title: "title",
      description: "description",
      statusId: "status_id",
      priority: "priority",
      startDate: "start_date",
      dueDate: "due_date",
      sortKey: "sort_key",
    },
  },
} as const;
type Parts = { group: ProjectGroup; status: ProjectStatus; column: ProjectColumn; item: ProjectItem };
export type PartKind = keyof Parts;
export type PartPatch<K extends PartKind> = Partial<Omit<Parts[K], "id" | "createdAt" | "updatedAt">>;

/** 한 공간의 프로젝트. 작업, 묶음, 열은 프로젝트가 속한 공간을 따른다. */
export interface ProjectsRepository {
  list(): Promise<ProjectSummary[]>;
  /** 완료하지 않은 작업 중 마감이 until 이전인 것 */
  upcoming(until: Day): Promise<ProjectTask[]>;
  /** 작업 이름과 설명에서 찾는다. */
  search(query: string): Promise<ProjectTask[]>;
  get(id: string): Promise<ProjectData | undefined>;
  create(name: string, color: TagColor): Promise<string>;
  update(id: string, patch: Partial<Omit<Project, "id">>): Promise<void>;
  remove(id: string): Promise<void>;
  /** 작업까지 통째로 다른 공간으로 옮긴다. 원래 공간에 남은 메모와의 연결은 메모도 같은 공간에 올 때까지 보이지 않는다. */
  moveToSpace(id: string, spaceId: string): Promise<void>;
  add<K extends PartKind>(projectId: string, kind: K, id: string, value: PartPatch<K>): Promise<void>;
  patch<K extends PartKind>(kind: K, id: string, patch: PartPatch<K>): Promise<void>;
  /** 작업을 지우면 그 아래 모든 단계의 하위 작업도, 묶음을 지우면 그 안의 작업도 함께 지운다. */
  removePart(kind: PartKind, id: string): Promise<void>;
  restorePart(kind: PartKind, id: string): Promise<void>;
  setValue(projectId: string, itemId: string, columnId: string, value: string): Promise<void>;
  updates(itemId: string): Promise<ItemUpdate[]>;
  /** images는 files에 저장한 주소. 사진이 있으면 body는 비어도 된다. */
  addUpdate(projectId: string, itemId: string, body: string, images?: string[]): Promise<void>;
  removeUpdate(id: string): Promise<void>;
  /** 작업의 설명에 붙은 사진 */
  images(itemId: string): Promise<ProjectImage[]>;
  addImages(projectId: string, itemId: string, files: string[]): Promise<void>;
  /** 설명의 사진과 기록의 사진 모두 */
  removeImage(id: string): Promise<void>;
  restoreImage(id: string): Promise<void>;
  linkNote(projectId: string, itemId: string | null, noteId: string): Promise<void>;
  unlinkNote(linkId: string): Promise<void>;
  /** 이 메모가 연결된 프로젝트와 작업 */
  linksOf(noteId: string): Promise<NoteBacklink[]>;
  /** 쓰기가 끝날 때마다 불린다. 해제 함수를 돌려준다. */
  subscribe(listener: () => void): () => void;
}
export interface NoteBacklink {
  projectId: string;
  projectName: string;
  itemId: string | null;
  itemTitle: string | null;
}

const toDb = (value: unknown) =>
  typeof value === "boolean" ? Number(value) : Array.isArray(value) ? JSON.stringify(value) : (value ?? null);

const DEFAULT_STATUSES: [string, TagColor, boolean][] = [
  ["할 일", "gray", false],
  ["진행 중", "orange", false],
  ["막힘", "red", false],
  ["완료", "green", true],
];

export function createProjectsRepository(db: SqlDb, spaceId: string, now: () => number = Date.now): ProjectsRepository {
  const listeners = new Set<() => void>();
  const write = async (sql: string, params: unknown[]) => {
    await db.execute(sql, params);
    listeners.forEach((l) => l());
  };
  const insertion = (table: string, values: Record<string, unknown>): Statement => {
    const at = now();
    const all = { ...values, created_at: at, updated_at: at };
    const names = Object.keys(all);
    return [
      `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(", ")})`,
      Object.values(all).map(toDb),
    ];
  };
  const insert = (table: string, values: Record<string, unknown>) => insertAll([insertion(table, values)]);
  async function insertAll(statements: Statement[]) {
    await db.batch(statements);
    listeners.forEach((l) => l());
  }
  const imageRows = (projectId: string, itemId: string, updateId: string | null, files: string[]) =>
    files.map((file) => insertion("project_images", { id: crypto.randomUUID(), project_id: projectId, item_id: itemId, update_id: updateId, file }));
  async function update(table: string, id: string, values: Record<string, unknown>) {
    const names = Object.keys(values);
    if (!names.length) return;
    await write(
      `UPDATE ${table} SET ${names.map((n, i) => `${n} = $${i + 1}`).join(", ")}, updated_at = $${names.length + 1}
       WHERE id = $${names.length + 2} AND deleted = 0`,
      [...Object.values(values).map(toDb), now(), id],
    );
  }
  const columnsOf = (kind: PartKind, patch: object) => {
    const fields = TABLES[kind].fields as Record<string, string>;
    return Object.fromEntries(
      Object.entries(patch)
        .filter(([k, v]) => k in fields && v !== undefined)
        .map(([k, v]) => [fields[k], v]),
    );
  };

  // 작업 i의 맨 위 작업이 속한 묶음. 자신이나 상위 작업, 묶음이 지워졌으면 NULL이다.
  // 하위 작업에 적힌 묶음은 쓰지 않는다. 0.4.0 앱은 묶음을 옮길 때 바로 아래 작업까지만 고친다.
  const liveGroup = `(WITH RECURSIVE up(id, parent_id, group_id, deleted) AS (
      SELECT i.id, i.parent_id, i.group_id, i.deleted
      UNION SELECT a.id, a.parent_id, a.group_id, a.deleted FROM up JOIN project_items a ON a.id = up.parent_id)
    SELECT g.id FROM up JOIN project_groups g ON g.id = up.group_id AND g.deleted = 0
    WHERE up.parent_id IS NULL AND NOT EXISTS (SELECT 1 FROM up WHERE deleted = 1))`;
  // 이름은 화면에서 쓰는 형태로 바꾼다.
  const itemColumns = `i.id, ${liveGroup} AS groupId, i.parent_id AS parentId, i.title, i.description,
    i.status_id AS statusId, i.priority, i.start_date AS startDate, i.due_date AS dueDate, i.sort_key AS sortKey,
    i.created_at AS createdAt, i.updated_at AS updatedAt`;
  const withStatus = "LEFT JOIN project_statuses s ON s.id = i.status_id AND s.deleted = 0";

  /** where에는 첫 매개변수 $1만 쓸 수 있다. $2는 공간이다. */
  const acrossProjects = (where: string, order: string, limit: number, param: unknown) =>
    db.select<ProjectTask>(
      `SELECT ${itemColumns}, pr.id AS projectId, pr.name AS projectName, pr.color AS projectColor,
         s.name AS statusName, s.color AS statusColor
       FROM project_items i ${withStatus} JOIN projects pr ON pr.id = i.project_id AND pr.deleted = 0 AND pr.space_id = $2
       WHERE i.deleted = 0 AND ${where} AND ${liveGroup} IS NOT NULL ORDER BY ${order} LIMIT ${limit}`,
      [param, spaceId],
    );

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async list() {
      const rows = await db.select<Omit<ProjectSummary, "archived"> & { archived: number }>(
        `SELECT pr.id, pr.name, pr.description, pr.color, pr.archived, pr.sort_key AS sortKey,
           COUNT(t.id) AS total, COALESCE(SUM(t.done), 0) AS done,
           COALESCE(SUM(t.done = 0 AND t.due_date < date('now', 'localtime')), 0) AS overdue,
           MAX(pr.updated_at, COALESCE(MAX(t.updated_at), 0)) AS updatedAt
         FROM projects pr LEFT JOIN (
           SELECT i.id, i.project_id, i.due_date, i.updated_at, COALESCE(s.is_done, 0) AS done
           FROM project_items i JOIN project_groups g ON g.id = i.group_id AND g.deleted = 0 ${withStatus}
           WHERE i.deleted = 0 AND i.parent_id IS NULL
         ) t ON t.project_id = pr.id
         WHERE pr.deleted = 0 AND pr.space_id = $1 GROUP BY pr.id ORDER BY pr.archived, pr.sort_key, pr.id`,
        [spaceId],
      );
      return rows.map((r) => ({ ...r, archived: !!r.archived }));
    },

    upcoming: (until) =>
      acrossProjects("pr.archived = 0 AND i.due_date <= $1 AND COALESCE(s.is_done, 0) = 0", "i.due_date, i.priority DESC, i.sort_key", 200, until),
    search(query) {
      const pattern = `%${query.trim().normalize("NFC").replace(/[\\%_]/g, "\\$&")}%`;
      return acrossProjects("(i.title LIKE $1 ESCAPE '\\' OR i.description LIKE $1 ESCAPE '\\')", "i.updated_at DESC", 30, pattern);
    },

    async get(id) {
      const q = <T>(columns: string, table: string) =>
        db.select<T>(`SELECT ${columns} FROM ${table} WHERE project_id = $1 AND deleted = 0 ORDER BY sort_key, id`, [id]);
      const [projects, groups, statuses, columns, items, values, notes] = await Promise.all([
        db.select<Omit<Project, "archived"> & { archived: number }>(
          "SELECT id, name, description, color, archived, sort_key AS sortKey FROM projects WHERE id = $1 AND deleted = 0 AND space_id = $2",
          [id, spaceId],
        ),
        q<ProjectGroup>("id, name, color, sort_key AS sortKey", "project_groups"),
        q<Omit<ProjectStatus, "isDone"> & { isDone: number }>(
          "id, name, color, sort_key AS sortKey, is_done AS isDone",
          "project_statuses",
        ),
        q<Omit<ProjectColumn, "options"> & { options: string }>("id, type, name, options, sort_key AS sortKey", "project_columns"),
        db.select<ProjectItem>(
          `SELECT ${itemColumns} FROM project_items i
           WHERE i.project_id = $1 AND i.deleted = 0 AND ${liveGroup} IS NOT NULL ORDER BY i.sort_key, i.id`,
          [id],
        ),
        db.select<{ item_id: string; column_id: string; value: string }>(
          "SELECT item_id, column_id, value FROM project_values WHERE project_id = $1 AND deleted = 0 AND value <> ''",
          [id],
        ),
        db.select<ProjectNoteLink>(
          `SELECT l.id, l.item_id AS itemId, l.note_id AS noteId FROM project_notes l
           WHERE l.project_id = $1 AND l.deleted = 0 AND l.note_id IN (SELECT id FROM note_spaces WHERE space_id = $2)
           ORDER BY l.created_at, l.id`,
          [id, spaceId],
        ),
      ]);
      if (!projects[0]) return undefined;
      return {
        project: { ...projects[0], archived: !!projects[0].archived },
        groups,
        statuses: statuses.map((s) => ({ ...s, isDone: !!s.isDone })),
        columns: columns.map((c) => ({ ...c, options: JSON.parse(c.options) })),
        items,
        values: Object.fromEntries(values.map((v) => [`${v.item_id}:${v.column_id}`, v.value])),
        notes,
      };
    },

    async create(name, color) {
      const id = crypto.randomUUID();
      const [last] = await db.select<{ key: string | null }>("SELECT max(sort_key) AS key FROM projects");
      await insert("projects", { id, space_id: spaceId, name, color, sort_key: generateKeyBetween(last?.key || null, null) });
      const keys = generateNKeysBetween(null, null, DEFAULT_STATUSES.length);
      for (const [i, [label, c, done]] of DEFAULT_STATUSES.entries()) {
        await insert("project_statuses", {
          id: crypto.randomUUID(), project_id: id, name: label, color: c, is_done: done, sort_key: keys[i],
        });
      }
      for (const [i, [label, c]] of [["이번 주", "blue"], ["다음", "purple"]].entries()) {
        await insert("project_groups", { id: crypto.randomUUID(), project_id: id, name: label, color: c, sort_key: keys[i] });
      }
      return id;
    },
    update: (id, patch) => update("projects", id, patch),
    remove: (id) => update("projects", id, { deleted: 1 }),
    moveToSpace: (id, target) => update("projects", id, { space_id: target }),

    add: (projectId, kind, id, value) =>
      insert(TABLES[kind].table, { id, project_id: projectId, ...columnsOf(kind, value) }),
    patch: (kind, id, patch) => update(TABLES[kind].table, id, columnsOf(kind, patch)),
    // 지운 상위 항목에 속한 것은 읽을 때 걸러지므로 표시는 한 행에만 한다. 되돌리기도 한 행이면 된다.
    removePart: (kind, id) => update(TABLES[kind].table, id, { deleted: 1 }),
    restorePart: (kind, id) => write(`UPDATE ${TABLES[kind].table} SET deleted = 0, updated_at = $1 WHERE id = $2`, [now(), id]),

    async setValue(projectId, itemId, columnId, value) {
      const at = now();
      await write(
        `INSERT INTO project_values (id, project_id, item_id, column_id, value, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET value = excluded.value, deleted = 0, updated_at = excluded.updated_at`,
        [await uuidFrom("project-value", itemId, columnId), projectId, itemId, columnId, value, at, at],
      );
    },

    async updates(itemId) {
      const [updates, images] = await Promise.all([
        db.select<Omit<ItemUpdate, "images">>(
          `SELECT id, body, created_at AS createdAt FROM project_updates
           WHERE item_id = $1 AND deleted = 0 ORDER BY created_at DESC, id`,
          [itemId],
        ),
        db.select<ProjectImage & { updateId: string }>(
          `SELECT id, file, update_id AS updateId FROM project_images
           WHERE item_id = $1 AND update_id IS NOT NULL AND deleted = 0 ORDER BY created_at, id`,
          [itemId],
        ),
      ]);
      return updates
        .map((u) => ({ ...u, images: images.filter((i) => i.updateId === u.id).map(({ id, file }) => ({ id, file })) }))
        // 글 없이 남긴 사진을 모두 지웠거나, 다른 기기에서 사진이 아직 오지 않았다.
        .filter((u) => u.body || u.images.length);
    },
    addUpdate(projectId, itemId, body, images = []) {
      const id = crypto.randomUUID();
      return insertAll([insertion("project_updates", { id, project_id: projectId, item_id: itemId, body }), ...imageRows(projectId, itemId, id, images)]);
    },
    removeUpdate: (id) => update("project_updates", id, { deleted: 1 }),

    images: (itemId) =>
      db.select(
        `SELECT id, file FROM project_images
         WHERE item_id = $1 AND update_id IS NULL AND deleted = 0 ORDER BY created_at, id`,
        [itemId],
      ),
    addImages: (projectId, itemId, files) => insertAll(imageRows(projectId, itemId, null, files)),
    removeImage: (id) => update("project_images", id, { deleted: 1 }),
    restoreImage: (id) => write("UPDATE project_images SET deleted = 0, updated_at = $1 WHERE id = $2", [now(), id]),

    async linkNote(projectId, itemId, noteId) {
      const at = now();
      await write(
        `INSERT INTO project_notes (id, project_id, item_id, note_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET deleted = 0, updated_at = excluded.updated_at`,
        [await uuidFrom("project-note", projectId, itemId ?? "", noteId), projectId, itemId, noteId, at, at],
      );
    },
    unlinkNote: (linkId) => update("project_notes", linkId, { deleted: 1 }),
    linksOf: (noteId) =>
      db.select(
        `SELECT l.project_id AS projectId, pr.name AS projectName, l.item_id AS itemId, i.title AS itemTitle
         FROM project_notes l JOIN projects pr ON pr.id = l.project_id AND pr.deleted = 0 AND pr.space_id = $2
         LEFT JOIN project_items i ON i.id = l.item_id
         WHERE l.note_id = $1 AND l.deleted = 0 AND (l.item_id IS NULL OR ${liveGroup} IS NOT NULL)
         ORDER BY pr.sort_key, l.item_id IS NOT NULL, l.created_at`,
        [noteId, spaceId],
      ),
  };
}

/** 같은 순서 값은 두 기기에서 따로 만들었을 때 생기며, 그때는 id로 순서를 정한다. */
export const bySortKey = (a: { sortKey: string; id: string }, b: { sortKey: string; id: string }) =>
  a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : a.id < b.id ? -1 : 1;

/** 정렬된 목록에서 beforeId 앞(없으면 맨 끝)에 놓을 순서 값 */
export function sortKeyBefore(rows: { id: string; sortKey: string }[], beforeId?: string | null): string {
  const at = beforeId ? rows.findIndex((r) => r.id === beforeId) : -1;
  if (at < 0) return generateKeyBetween(rows.at(-1)?.sortKey || null, null);
  const upper = rows[at].sortKey;
  const lower = rows.slice(0, at).filter((r) => r.sortKey < upper).at(-1);
  return generateKeyBetween(lower?.sortKey || null, upper);
}
