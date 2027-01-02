import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { bySortKey, sortKeyBefore, type PartKind, type PartPatch, type ProjectData, type ProjectItem } from "@/data/projects";
import { useRemembered } from "@/lib/useRemembered";

const LIST = { group: "groups", status: "statuses", column: "columns", item: "items" } as const;
const NOUN: Record<PartKind, string> = { group: "묶음을", status: "상태를", column: "열을", item: "작업을" };

export type ProjectActions = ReturnType<typeof useProject>["actions"];

/** 아래로 이어지는 모든 단계의 하위 작업 */
function below(items: ProjectItem[], id: string): ProjectItem[] {
  return items.filter((i) => i.parentId === id).flatMap((i) => [i, ...below(items, i.id)]);
}

/** 프로젝트 하나를 읽고 고친다. 화면을 먼저 바꾸고 저장하며, 저장이 모두 끝나면 다시 읽어 맞춘다. */
export function useProject(id: string) {
  const { projects: repo } = useRepos();
  /** undefined: 읽는 중, null: 없는 프로젝트 */
  const [data, setData] = useRemembered<ProjectData | null | undefined>(repo, `project:${id}`, undefined);
  const current = useRef(data);
  const pending = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const show = useCallback((next: ProjectData | null) => {
    current.current = next;
    setData(next);
  }, [setData]);
  const load = useCallback(async () => {
    if (pending.current) return;
    const next = (await repo.get(id)) ?? null;
    if (!pending.current) show(next);
  }, [repo, id, show]);
  useEffect(() => {
    void load();
    return repo.subscribe(() => void load());
  }, [load, repo]);

  const actions = useMemo(() => {
    const mutate = (local: (d: ProjectData) => ProjectData, remote: () => Promise<unknown>) => {
      if (!current.current) return;
      show(local(current.current));
      pending.current++;
      queue.current = queue.current
        .then(remote)
        .catch((error) => {
          console.error(error);
          toast.error("저장하지 못했습니다. 다시 시도해 주세요.");
        })
        .then(() => {
          pending.current--;
          return load();
        });
    };
    const patchList = <K extends PartKind>(d: ProjectData, kind: K, partId: string, patch: PartPatch<K>): ProjectData => ({
      ...d,
      [LIST[kind]]: (d[LIST[kind]] as { id: string; sortKey: string }[])
        .map((x) => (x.id === partId ? { ...x, ...patch } : x))
        .sort(bySortKey),
    });

    const patch = <K extends PartKind>(kind: K, partId: string, value: PartPatch<K>) =>
      mutate((d) => patchList(d, kind, partId, value), () => repo.patch(kind, partId, value));

    const add = <K extends PartKind>(kind: K, value: PartPatch<K>) => {
      const partId = crypto.randomUUID();
      const d = current.current!;
      const full = { sortKey: sortKeyBefore(d[LIST[kind]]), ...value };
      const now = Date.now();
      const blank =
        kind === "item"
          ? { parentId: null, title: "", description: "", statusId: null, priority: 0, startDate: null, dueDate: null, createdAt: now, updatedAt: now }
          : {};
      mutate(
        (x) => ({ ...x, [LIST[kind]]: [...x[LIST[kind]], { ...blank, ...full, id: partId }].sort(bySortKey) }),
        () => repo.add(id, kind, partId, full),
      );
      return partId;
    };

    return {
      patch,
      add,
      updateProject: (value: Partial<ProjectData["project"]>) =>
        mutate((d) => ({ ...d, project: { ...d.project, ...value } }), () => repo.update(id, value)),
      addItem(value: PartPatch<"item"> & { groupId: string }) {
        const first = current.current!.statuses.find((s) => !s.isDone);
        return add("item", { statusId: first?.id ?? null, ...value });
      },
      remove(kind: PartKind, partId: string) {
        const d = current.current!;
        const { items } = d;
        const subs = kind === "item" ? below(items, partId) : [];
        const gone = new Set([partId, ...subs.map((i) => i.id)]);
        mutate(
          (d) => ({
            ...d,
            [LIST[kind]]: (d[LIST[kind]] as { id: string }[]).filter((x) => !gone.has(x.id)),
            ...(kind === "group" && { items: d.items.filter((i) => i.groupId !== partId) }),
          }),
          () => repo.removePart(kind, partId),
        );
        const inGroup = kind === "group" ? items.filter((i) => i.groupId === partId).length : 0;
        const name = kind === "item" ? items.find((i) => i.id === partId)?.title : d[LIST[kind]].find((x) => x.id === partId)?.name;
        const along = subs.length ? `하위 작업 ${subs.length}개와 함께 ` : inGroup ? `작업 ${inGroup}개와 함께 ` : "";
        toast(`"${name || "제목 없음"}" ${NOUN[kind]} ${along}지웠습니다.`, {
          action: { label: "되돌리기", onClick: () => void repo.restorePart(kind, partId) },
        });
      },
      /** beforeId 앞(없으면 맨 끝)으로 옮기면서 묶음이나 상태도 바꾼다. */
      moveItem(itemId: string, beforeId: string | null, value: PartPatch<"item"> = {}) {
        if (itemId === beforeId) return;
        const d = current.current!;
        const sortKey = sortKeyBefore([...d.items].filter((i) => i.id !== itemId).sort(bySortKey), beforeId);
        const children = value.groupId ? below(d.items, itemId) : [];
        mutate(
          (x) =>
            children.reduce(
              (acc, c) => patchList(acc, "item", c.id, { groupId: value.groupId }),
              patchList(x, "item", itemId, { ...value, sortKey }),
            ),
          async () => {
            await repo.patch("item", itemId, { ...value, sortKey });
            for (const c of children) await repo.patch("item", c.id, { groupId: value.groupId });
          },
        );
      },
      /** 묶음, 열, 상태의 순서를 한 칸 옮긴다. */
      shift(kind: "group" | "column" | "status", partId: string, by: -1 | 1) {
        const rows = current.current![LIST[kind]] as { id: string; sortKey: string }[];
        const at = rows.findIndex((r) => r.id === partId);
        if (at + by < 0 || at + by >= rows.length) return;
        const rest = rows.filter((r) => r.id !== partId);
        patch(kind, partId, { sortKey: sortKeyBefore(rest, rest[at + by]?.id) });
      },
      setValue: (itemId: string, columnId: string, value: string) =>
        mutate(
          (d) => ({ ...d, values: { ...d.values, [`${itemId}:${columnId}`]: value } }),
          () => repo.setValue(id, itemId, columnId, value),
        ),
      linkNote: (itemId: string | null, noteId: string) => repo.linkNote(id, itemId, noteId),
      unlinkNote: (linkId: string) =>
        mutate((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== linkId) }), () => repo.unlinkNote(linkId)),
    };
  }, [repo, id, load, show]);

  return { data, actions };
}
