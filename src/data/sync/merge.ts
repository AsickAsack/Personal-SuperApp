import type { Row, SyncedTable } from "./tables";

export interface Merged {
  row: Row;
  /** 서버에 있는 것과 달라 다시 올려야 하는지 */
  dirty: boolean;
  /** 같은 글을 양쪽에서 고쳐 밀린 쪽. keepsText인 표에만 있다. */
  lost?: Row;
}

/**
 * 이 기기에서 고친 행(local)과 서버에서 받은 행(remote)을 합친다.
 * base(고치기 전 행)와 비교해 한쪽만 고친 열은 그대로 살리고, 둘 다 고친 열은 수정 시각이 늦은 쪽을 쓴다. 같은 시각이면 서버 쪽이다.
 * base가 없으면(처음 연결할 때, 양쪽에서 따로 만든 행) 행 전체를 늦은 쪽으로 한다.
 */
export function merge({ groups = [], keepsText }: SyncedTable, base: Row | null, local: Row, remote: Row): Merged {
  const localWins = Number(local.updated_at) > Number(remote.updated_at);
  const text = keepsText ? groups[0] : [];
  // 글은 글을 고친 시각으로 겨룬다. 나중에 위치나 즐겨찾기만 바꾼 쪽이 글까지 이기지 않게 한다.
  const textWins = Number(local.edited_at) === Number(remote.edited_at) ? localWins : Number(local.edited_at) > Number(remote.edited_at);
  // 이전 버전 앱이 보낸 행에는 새 열이 없다. 그때는 이 기기의 값을 지킨다.
  const differs = (a: Row, b: Row, columns: string[]) => columns.some((c) => a[c] !== undefined && b[c] !== undefined && a[c] !== b[c]);
  const row: Row = { ...local, ...remote };
  let lost: Row | undefined;
  const take = (columns: string[]) => columns.forEach((c) => local[c] !== undefined && (row[c] = local[c]));
  /** row에 이긴 쪽을 적은 뒤에 부른다. */
  const keepLoser = () => {
    if (text.length && differs(local, remote, text)) lost = text.every((c) => row[c] === local[c]) ? remote : local;
  };

  if (!base) {
    if (localWins) take(Object.keys(local));
    keepLoser();
  } else {
    const grouped = new Set([...groups.flat(), "id", "created_at", "updated_at", "deleted"]);
    for (const unit of [...groups, ...Object.keys(local).filter((c) => !grouped.has(c)).map((c) => [c])]) {
      if (!differs(base, local, unit)) continue;
      const both = differs(base, remote, unit);
      if (!both || (unit === text ? textWins : localWins)) take(unit);
      if (both && unit === text) keepLoser();
    }
    // 지우기와 되살리기는 바꾼 쪽을 따른다. 다만 지운 뒤에 글을 더 고쳤으면 그 글을 잃지 않게 살려 둔다.
    if (local.deleted !== base.deleted) row.deleted = local.deleted;
    if (local.deleted !== remote.deleted && text.length) {
      const alive = local.deleted ? remote : local;
      if (differs(base, alive, text) && Number(alive.edited_at) > Number((local.deleted ? local : remote).updated_at)) row.deleted = 0;
    }
    row.updated_at = Math.max(Number(local.updated_at), Number(remote.updated_at));
  }
  const changed = (c: string) => {
    if (remote[c] !== undefined) return row[c] !== remote[c];
    return base ? differs(base, local, [c]) : localWins;
  };
  const dirty = Object.keys(row).some((c) => c !== "updated_at" && changed(c));
  if (!dirty) row.updated_at = remote.updated_at;
  return { row, dirty, lost };
}
