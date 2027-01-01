import type { Day } from "@/lib/dates";
import type { SqlDb, Statement } from "./db";

export interface Place {
  id: string;
  name: string;
  kind: string;
  address: string;
  /** 지도에 직접 찍은 핀. 없으면 둘 다 null */
  lat: number | null;
  lng: number | null;
  mapUrl: string;
  createdAt: number;
}
export type Way = "dine" | "delivery" | "takeout";
export interface Photo {
  id: string;
  /** FilesRepository의 주소 */
  file: string;
}
export interface Visit {
  id: string;
  placeId: string;
  date: Day;
  way: Way;
  menu: string;
  /** 반 개 단위의 별점 1~10 */
  rating: number | null;
  comment: string;
  amount: number | null;
  again: boolean | null;
  photos: Photo[];
  createdAt: number;
}
export type PlaceInput = Omit<Place, "createdAt">;
export type VisitInput = Omit<Visit, "createdAt" | "photos">;
export interface FoodData {
  places: Place[];
  /** 최근에 먹은 것부터 */
  visits: Visit[];
}

/** 먹은 곳과 먹은 기록. 공간과 상관없이 하나다. */
export interface FoodRepository {
  /** 지우지 않은 모든 것. 한 사람의 기록이라 전부 메모리에 올려 고르고 정렬한다. */
  load(): Promise<FoodData>;
  /** 가게와 기록을 한 번에 저장한다. 없으면 만들고, 지운 것이면 되살린다. newPhotos는 files에 저장한 주소, gonePhotos는 뺄 사진의 id */
  save(change: { place?: PlaceInput; visit?: VisitInput; newPhotos?: string[]; gonePhotos?: string[] }): Promise<void>;
  removePlace(id: string): Promise<void>;
  restorePlace(id: string): Promise<void>;
  removeVisit(id: string): Promise<void>;
  restoreVisit(id: string): Promise<void>;
  removePhoto(id: string): Promise<void>;
  restorePhoto(id: string): Promise<void>;
  /** 쓰기가 끝날 때마다 불린다. 해제 함수를 돌려준다. */
  subscribe(listener: () => void): () => void;
}

export function createFoodRepository(db: SqlDb, now: () => number = Date.now): FoodRepository {
  const listeners = new Set<() => void>();
  const write = async (statements: Statement[]) => {
    await db.batch(statements);
    listeners.forEach((l) => l());
  };
  const upsert = (table: string, values: Record<string, string | number | null>): Statement => {
    const at = now();
    const names = [...Object.keys(values), "created_at", "updated_at"];
    const set = names.filter((n) => n !== "id" && n !== "created_at").map((n) => `${n} = excluded.${n}`);
    return [
      `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(", ")})
       ON CONFLICT (id) DO UPDATE SET ${set.join(", ")}, deleted = 0`,
      [...Object.values(values), at, at],
    ];
  };
  const mark = (table: string, deleted: 0 | 1) => (id: string) => write([[`UPDATE ${table} SET deleted = ${deleted}, updated_at = $1 WHERE id = $2`, [now(), id]]]);

  return {
    async load() {
      const [places, visits, photos] = await Promise.all([
        db.select<Place>(`SELECT id, name, kind, address, lat, lng, map_url AS "mapUrl", created_at AS "createdAt" FROM food_places WHERE deleted = 0 ORDER BY created_at DESC, id`),
        db.select<Omit<Visit, "again" | "photos"> & { again: number | null }>(
          `SELECT v.id, v.place_id AS "placeId", v.date, v.way, v.menu, v.rating, v.comment, v.amount, v.again, v.created_at AS "createdAt"
           FROM food_visits v JOIN food_places p ON p.id = v.place_id AND p.deleted = 0
           WHERE v.deleted = 0 ORDER BY v.date DESC, v.created_at DESC, v.id`,
        ),
        db.select<Photo & { visitId: string }>(`SELECT id, visit_id AS "visitId", file FROM food_photos WHERE deleted = 0 ORDER BY created_at, id`),
      ]);
      const byVisit = new Map<string, Photo[]>();
      for (const { visitId, ...photo } of photos) byVisit.set(visitId, [...(byVisit.get(visitId) ?? []), photo]);
      return { places, visits: visits.map((v) => ({ ...v, again: v.again === null ? null : v.again === 1, photos: byVisit.get(v.id) ?? [] })) };
    },
    save({ place, visit, newPhotos = [], gonePhotos = [] }) {
      const statements: Statement[] = [];
      if (place) {
        const { id, name, kind, address, lat, lng, mapUrl } = place;
        statements.push(upsert("food_places", { id, name, kind, address, lat, lng, map_url: mapUrl }));
      }
      if (visit) {
        const { id, placeId, date, way, menu, rating, comment, amount, again } = visit;
        statements.push(upsert("food_visits", { id, place_id: placeId, date, way, menu, rating, comment, amount, again: again === null ? null : Number(again) }));
        for (const file of newPhotos) statements.push(upsert("food_photos", { id: crypto.randomUUID(), visit_id: id, file }));
      }
      for (const id of gonePhotos) statements.push(["UPDATE food_photos SET deleted = 1, updated_at = $1 WHERE id = $2", [now(), id]]);
      return write(statements);
    },
    removePlace: mark("food_places", 1),
    restorePlace: mark("food_places", 0),
    removeVisit: mark("food_visits", 1),
    restoreVisit: mark("food_visits", 0),
    removePhoto: mark("food_photos", 1),
    restorePhoto: mark("food_photos", 0),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
