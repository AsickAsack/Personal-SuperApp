import { expect, test } from "vitest";
import { createReviewsRepository, type WorkInput } from "./reviews";
import { openTestDb } from "./testDb";

const work: WorkInput = {
  id: "w", kind: "book", title: "어느 책", creator: "어느 작가", source: "", category: "소설", status: "done", startedOn: "2027-01-01", endedOn: "2027-01-03",
  rating: 9, body: "독후감", good: "", bad: "", insight: "", quotes: "첫 문장", cover: { file: "superapp-file:c", x: 0.2, y: 0.8, zoom: 1.5 },
};

test("리뷰와 사진을 저장하고, 고치고, 지웠다 되살린다", async () => {
  let clock = 1000;
  const reviews = createReviewsRepository(await openTestDb(), () => ++clock);
  let told = 0;
  reviews.subscribe(() => told++);
  await reviews.save({ work, newPhotos: ["superapp-file:1", "superapp-file:2"] });
  const [first] = await reviews.load();
  expect(first).toMatchObject(work);
  await reviews.save({ work: { ...work, status: "doing", endedOn: null, rating: null, cover: null }, newPhotos: ["superapp-file:3"], gonePhotos: [first.photos[0].id] });
  const [next] = await reviews.load();
  expect(next).toMatchObject({ status: "doing", endedOn: null, rating: null, cover: null, createdAt: first.createdAt });
  expect(next.photos.map((p) => p.file)).toEqual(["superapp-file:2", "superapp-file:3"]);
  await reviews.remove("w");
  expect(await reviews.load()).toEqual([]);
  await reviews.restore("w");
  expect(await reviews.load()).toEqual([next]);
  expect(told).toBe(4);
});
