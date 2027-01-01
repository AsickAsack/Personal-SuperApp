import { generateKeyBetween } from "fractional-indexing";
import type { TagColor } from "@/lib/tagColors";
import type { SqlDb } from "./db";

/** 처음부터 있는 공간. 모든 기기에서 같고 지울 수 없어, 공간은 언제나 하나 이상이다. */
export const DEFAULT_SPACE = "00000000-0000-8000-8000-000000000001";

/** 메모, 캘린더, 프로젝트를 완전히 나누는 단위 (개인, 회사1, 회사2) */
export interface Space {
  id: string;
  name: string;
  color: TagColor;
  sortKey: string;
}

export interface SpacesRepository {
  list(): Promise<Space[]>;
  /** 지운 공간. 최근에 지운 것부터 */
  removed(): Promise<Space[]>;
  create(name: string, color: TagColor): Promise<string>;
  update(id: string, patch: { name: string; color: TagColor }): Promise<void>;
  /** 공간에만 지운 표시를 한다. 안의 내용은 그대로 남아 어디에도 보이지 않고, restore로 모두 되돌아온다. */
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  /** 쓰기가 끝날 때마다 불린다. 해제 함수를 돌려준다. */
  subscribe(listener: () => void): () => void;
}

export function createSpacesRepository(db: SqlDb, now: () => number = Date.now): SpacesRepository {
  const listeners = new Set<() => void>();
  const write = async (sql: string, params: unknown[]) => {
    await db.execute(sql, params);
    listeners.forEach((l) => l());
  };
  const list = () => db.select<Space>("SELECT id, name, color, sort_key AS sortKey FROM spaces WHERE deleted = 0 ORDER BY sort_key, id");
  const cleanName = (text: string) => {
    const name = text.trim().normalize("NFC");
    if (!name) throw new Error("공간 이름이 비어 있습니다.");
    return name;
  };

  return {
    list,
    removed: () => db.select<Space>("SELECT id, name, color, sort_key AS sortKey FROM spaces WHERE deleted = 1 ORDER BY updated_at DESC"),
    async create(name, color) {
      const id = crypto.randomUUID();
      const at = now();
      await write("INSERT INTO spaces (id, name, color, sort_key, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)", [
        id, cleanName(name), color, generateKeyBetween((await list()).at(-1)?.sortKey ?? null, null), at, at,
      ]);
      return id;
    },
    update: async (id, { name, color }) =>
      write("UPDATE spaces SET name = $1, color = $2, updated_at = $3 WHERE id = $4 AND deleted = 0", [cleanName(name), color, now(), id]),
    async remove(id) {
      if (id === DEFAULT_SPACE) throw new Error("기본 공간은 지울 수 없습니다.");
      await write("UPDATE spaces SET deleted = 1, updated_at = $1 WHERE id = $2", [now(), id]);
    },
    restore: (id) => write("UPDATE spaces SET deleted = 0, updated_at = $1 WHERE id = $2", [now(), id]),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
