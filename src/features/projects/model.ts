import { bySortKey, type Priority, type ProjectColumn, type ProjectData, type ProjectItem, type ProjectStatus } from "@/data/projects";
import { formatShortDay, today, type Day } from "@/lib/dates";
import type { TagColor } from "@/lib/tagColors";

export const PRIORITIES: { value: Priority; label: string; color: TagColor }[] = [
  { value: 4, label: "긴급", color: "red" },
  { value: 3, label: "높음", color: "orange" },
  { value: 2, label: "보통", color: "blue" },
  { value: 1, label: "낮음", color: "gray" },
];
export const COLUMN_TYPES = { text: "텍스트", number: "숫자", select: "선택", date: "날짜", checkbox: "체크박스", link: "링크" } as const;

export interface Filter {
  query: string;
  /** 비어 있으면 모두. "none"은 상태 없음 */
  statuses: string[];
  priorities: Priority[];
  hideDone: boolean;
  sort: "manual" | "due" | "priority" | "title" | "updated";
}
export const NO_FILTER: Filter = { query: "", statuses: [], priorities: [], hideDone: false, sort: "manual" };
export const SORTS = { manual: "직접 정한 순서", due: "마감 빠른 순", priority: "우선순위 높은 순", title: "이름순", updated: "최근 수정순" } as const;
export const isFiltering = (f: Filter) => !!f.query.trim() || f.statuses.length > 0 || f.priorities.length > 0 || f.hideDone;

export interface TreeItem {
  item: ProjectItem;
  /** 최상위 작업이 0 */
  depth: number;
}
export interface ProjectIndex {
  statusOf: (item: ProjectItem) => ProjectStatus | undefined;
  isDone: (item: ProjectItem) => boolean;
  /** 거르지 않은 바로 아래 하위 작업 */
  children: (parentId: string) => ProjectItem[];
  /** 맨 위 작업부터 바로 위 작업까지 */
  ancestors: (item: ProjectItem) => ProjectItem[];
  /** 아래로 이어지는 모든 단계의 하위 작업을 보이는 순서대로. open이 거짓인 작업의 아래는 건너뛴다. */
  descendants: (parentId: string, open?: (item: ProjectItem) => boolean) => TreeItem[];
  /** 찾는 말이 이 작업의 아래 어딘가에 있는지. 찾는 말이 없으면 거짓 */
  hitBelow: (item: ProjectItem) => boolean;
  /** 거르고 정렬한 최상위 작업 */
  roots: ProjectItem[];
  noteCount: (itemId: string) => number;
}

export function indexProject(data: ProjectData, filter: Filter): ProjectIndex {
  const statuses = new Map(data.statuses.map((s) => [s.id, s]));
  const byParent = new Map<string, ProjectItem[]>();
  const items = [...data.items].sort(bySortKey);
  for (const item of items) if (item.parentId) byParent.set(item.parentId, [...(byParent.get(item.parentId) ?? []), item]);
  const statusOf = (i: ProjectItem) => (i.statusId ? statuses.get(i.statusId) : undefined);
  const isDone = (i: ProjectItem) => !!statusOf(i)?.isDone;
  const children = (id: string) => byParent.get(id) ?? [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const ancestors = (item: ProjectItem) => {
    const path: ProjectItem[] = [];
    for (let p = byId.get(item.parentId ?? ""); p && !path.includes(p); p = byId.get(p.parentId ?? "")) path.unshift(p);
    return path;
  };
  const descendants = (id: string, open: (item: ProjectItem) => boolean = () => true) => {
    const walk = (parent: string, depth: number): TreeItem[] =>
      children(parent).flatMap((item) => [{ item, depth }, ...(open(item) ? walk(item.id, depth + 1) : [])]);
    const top = byId.get(id);
    return walk(id, top ? ancestors(top).length + 1 : 1);
  };
  const query = filter.query.trim().normalize("NFC").toLowerCase();
  const contains = (i: ProjectItem): boolean =>
    i.title.toLowerCase().includes(query) || i.description.toLowerCase().includes(query) || children(i.id).some(contains);
  const hitBelow = (i: ProjectItem) => !!query && children(i.id).some(contains);

  const roots = items.filter(
    (i) =>
      !i.parentId &&
      (!query || contains(i)) &&
      (!filter.statuses.length || filter.statuses.includes(statusOf(i)?.id ?? "none")) &&
      (!filter.priorities.length || filter.priorities.includes(i.priority)) &&
      (!filter.hideDone || !isDone(i)),
  );
  const compare: Record<Filter["sort"], ((a: ProjectItem, b: ProjectItem) => number) | undefined> = {
    manual: undefined,
    due: (a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
    priority: (a, b) => b.priority - a.priority,
    title: (a, b) => a.title.localeCompare(b.title, "ko", { numeric: true }),
    updated: (a, b) => b.updatedAt - a.updatedAt,
  };
  if (compare[filter.sort]) roots.sort(compare[filter.sort]);
  return { statusOf, isDone, children, ancestors, descendants, hitBelow, roots, noteCount: (id) => data.notes.filter((n) => n.itemId === id).length };
}

export function formatRange(start: Day | null, due: Day | null) {
  if (!start && !due) return "";
  if (!start || !due || start === due) return `${formatShortDay((due ?? start)!)}${start && !due ? "부터" : ""}`;
  const same = start.slice(0, 7) === due.slice(0, 7);
  return `${formatShortDay(start)} – ${same ? `${Number(due.slice(8))}일` : formatShortDay(due)}`;
}
export const isOverdue = (item: { dueDate: Day | null }, done: boolean) => !done && !!item.dueDate && item.dueDate < today();

/** 숫자 열의 값. 쉼표와 단위를 붙여 적어도 읽는다. */
export function parseNumber(value: string): number | undefined {
  const n = Number(value.replace(/[,\s원₩]/g, ""));
  return value.trim() && Number.isFinite(n) ? n : undefined;
}
export const numberSum = (column: ProjectColumn, items: ProjectItem[], values: Record<string, string>) =>
  items.reduce((sum, i) => sum + (parseNumber(values[`${i.id}:${column.id}`] ?? "") ?? 0), 0);

export const safeUrl = (value: string) => {
  const url = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  return /^(https?|mailto):/i.test(url) && URL.canParse(url) ? url : undefined;
};
