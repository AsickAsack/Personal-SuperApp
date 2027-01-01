import type { NoteSummary } from "@/data/notes";

export interface NoteTree {
  byId: Map<string, NoteSummary>;
  /** 휴지통에 없는 하위 페이지. 최상위는 null */
  children: Map<string | null, NoteSummary[]>;
  favorites: NoteSummary[];
  /** 직접 휴지통에 넣은 페이지. 최근 것부터 */
  trash: NoteSummary[];
  /** 자신이나 상위 페이지가 휴지통에 있는지 */
  isTrashed(id: string): boolean;
  /** 잠긴 그룹 안에 있는지. 이때 byId에는 없다. */
  isHidden(id: string): boolean;
  /** 최상위부터 바로 위까지 */
  ancestors(id: string): NoteSummary[];
}

export function buildTree(list: NoteSummary[], hidden: string[] = []): NoteTree {
  const hiddenIds = new Set(hidden);
  const byId = new Map(list.map((n) => [n.id, n]));
  const ancestors = (id: string) => {
    const path: NoteSummary[] = [];
    const seen = new Set([id]);
    // 두 기기에서 서로의 아래로 옮기면 고리가 생길 수 있으므로 한 번 본 페이지에서 멈춘다.
    for (let p = byId.get(id)?.parentId; p && byId.has(p) && !seen.has(p); p = byId.get(p)!.parentId) {
      seen.add(p);
      path.unshift(byId.get(p)!);
    }
    return path;
  };
  const isTrashed = (id: string) => byId.get(id)?.trashedAt != null || ancestors(id).some((n) => n.trashedAt !== null);

  const children = new Map<string | null, NoteSummary[]>();
  for (const note of list) {
    if (note.trashedAt !== null) continue;
    // 상위 페이지가 없거나 고리에 갇힌 페이지는 잃어버리지 않도록 최상위에 보여준다.
    const top = ancestors(note.id)[0];
    const orphan = !note.parentId || !byId.has(note.parentId) || (top !== undefined && top.parentId !== null && byId.has(top.parentId));
    const key = orphan ? null : note.parentId;
    children.set(key, [...(children.get(key) ?? []), note]);
  }
  // 최상위에서는 그룹을 먼저 놓는다.
  const top = children.get(null);
  if (top) children.set(null, [...top.filter((n) => n.kind === "group"), ...top.filter((n) => n.kind !== "group")]);
  return {
    byId,
    children,
    favorites: list
      .filter((n) => n.favoriteKey !== null && !isTrashed(n.id))
      .sort((a, b) => (a.favoriteKey! < b.favoriteKey! ? -1 : 1)),
    trash: list.filter((n) => n.trashedAt !== null).sort((a, b) => b.trashedAt! - a.trashedAt!),
    isTrashed,
    isHidden: (id) => hiddenIds.has(id),
    ancestors,
  };
}

export interface TreeRow {
  note: NoteSummary;
  depth: number;
  hasChildren: boolean;
  open: boolean;
}

/** 펼친 페이지만 위에서 아래로 늘어놓는다. */
export function flattenTree(tree: NoteTree, expanded: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const note of tree.children.get(parent) ?? []) {
      const hasChildren = tree.children.has(note.id);
      const open = hasChildren && expanded.has(note.id);
      rows.push({ note, depth, hasChildren, open });
      if (open) walk(note.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

/** 휴지통에 없는 페이지. 최근에 고친 것부터 */
export const recentPages = (tree: NoteTree) =>
  [...tree.byId.values()].filter((n) => n.kind === "page" && !tree.isTrashed(n.id)).sort((a, b) => b.editedAt - a.editedAt);

export const noteTitle = (note: { title: string } | undefined) => note?.title || "제목 없음";
