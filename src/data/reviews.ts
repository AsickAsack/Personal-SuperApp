import type { Day } from "@/lib/dates";
import type { SqlDb, Statement } from "./db";
import { createRows, type Listener } from "./rows";

export type WorkKind = "game" | "watch" | "book";
export type Status = "doing" | "done" | "dropped";
/** 길게 적는 칸. 종류마다 쓰는 칸이 다르다. */
export type TextField = "body" | "good" | "bad" | "insight" | "quotes";
export interface ReviewPhoto {
  id: string;
  /** FilesRepository의 주소 */
  file: string;
}
/** 자리에 맞춘 썸네일. 그림은 자르지 않고 보이는 곳만 적는다. */
export interface CoverImage {
  file: string;
  /** 보이는 곳. 0(왼쪽, 위 끝)~1(오른쪽, 아래 끝) */
  x: number;
  y: number;
  /** 1이면 자리를 꽉 채운 크기, 클수록 확대. 0이면 그림 전체를 보인다. */
  zoom: number;
}
/** 게임, 영화·드라마, 책 하나의 리뷰 */
export interface Work extends Record<TextField, string> {
  id: string;
  kind: WorkKind;
  title: string;
  creator: string;
  source: string;
  category: string;
  status: Status;
  startedOn: Day | null;
  endedOn: Day | null;
  /** 반 개 단위의 별점 1~10 */
  rating: number | null;
  /** 없으면 첫 사진을 대신 쓴다. */
  cover: CoverImage | null;
  photos: ReviewPhoto[];
  createdAt: number;
}
export type WorkInput = Omit<Work, "createdAt" | "photos">;

/** 맛집을 뺀 리뷰. 공간과 상관없이 하나다. */
export interface ReviewsRepository {
  /** 지우지 않은 모든 것. 한 사람의 기록이라 전부 메모리에 올려 고르고 정렬한다. */
  load(): Promise<Work[]>;
  /** 없으면 만들고, 지운 것이면 되살린다. newPhotos는 files에 저장한 주소, gonePhotos는 뺄 사진의 id */
  save(change: { work: WorkInput; newPhotos?: string[]; gonePhotos?: string[] }): Promise<void>;
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  removePhoto(id: string): Promise<void>;
  restorePhoto(id: string): Promise<void>;
  /** 쓰기가 끝날 때마다 불린다. 쓰기는 구독자가 다시 읽을 때까지 기다린다. 해제 함수를 돌려준다. */
  subscribe(listener: Listener): () => void;
}

export function createReviewsRepository(db: SqlDb, now: () => number = Date.now): ReviewsRepository {
  const rows = createRows(db, now);
  return {
    async load() {
      const [works, photos] = await Promise.all([
        db.select<Omit<Work, "photos" | "cover"> & { cover: string; x: number; y: number; zoom: number }>(
          `SELECT id, kind, title, creator, source, category, status, started_on AS "startedOn", ended_on AS "endedOn", rating,
             body, good, bad, insight, quotes, cover, cover_x AS x, cover_y AS y, cover_zoom AS zoom, created_at AS "createdAt"
           FROM reviews WHERE deleted = 0 ORDER BY created_at DESC, id`,
        ),
        db.select<ReviewPhoto & { reviewId: string }>(`SELECT id, review_id AS "reviewId", file FROM review_photos WHERE deleted = 0 ORDER BY created_at, id`),
      ]);
      const byWork = new Map<string, ReviewPhoto[]>();
      for (const { reviewId, ...photo } of photos) byWork.set(reviewId, [...(byWork.get(reviewId) ?? []), photo]);
      return works.map(({ cover, x, y, zoom, ...w }) => ({ ...w, cover: cover ? { file: cover, x, y, zoom } : null, photos: byWork.get(w.id) ?? [] }));
    },
    save({ work, newPhotos = [], gonePhotos = [] }) {
      const { id, kind, title, creator, source, category, status, startedOn, endedOn, rating, body, good, bad, insight, quotes, cover } = work;
      const statements: Statement[] = [
        rows.upsert("reviews", { id, kind, title, creator, source, category, status, started_on: startedOn, ended_on: endedOn, rating, body, good, bad, insight, quotes, cover: cover?.file ?? "", cover_x: cover?.x ?? 0.5, cover_y: cover?.y ?? 0.5, cover_zoom: cover?.zoom ?? 1 }),
      ];
      for (const file of newPhotos) statements.push(rows.upsert("review_photos", { id: crypto.randomUUID(), review_id: id, file }));
      for (const photo of gonePhotos) statements.push(rows.marked("review_photos", 1, photo));
      return rows.write(statements);
    },
    remove: rows.remover("reviews"),
    restore: rows.restorer("reviews"),
    removePhoto: rows.remover("review_photos"),
    restorePhoto: rows.restorer("review_photos"),
    subscribe: rows.subscribe,
  };
}
