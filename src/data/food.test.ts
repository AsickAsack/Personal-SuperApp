import { beforeEach, expect, test } from "vitest";
import { createFoodRepository, type FoodRepository, type PlaceInput, type VisitInput } from "./food";
import { openTestDb } from "./testDb";

let food: FoodRepository;
const place: PlaceInput = { id: "p", name: "어느식당", kind: "한식", address: "", lat: 37.55, lng: 126.92, mapUrl: "" };
const visit: VisitInput = { id: "v", placeId: "p", date: "2027-01-01", way: "delivery", menu: "국밥", rating: 9, comment: "", amount: 9000, again: false };

beforeEach(async () => {
  let clock = 1000;
  food = createFoodRepository(await openTestDb(), () => ++clock);
});

test("가게와 기록, 사진을 함께 저장하고 고친다", async () => {
  let told = 0;
  food.subscribe(() => told++);
  await food.save({ place, visit, newPhotos: ["superapp-file:1", "superapp-file:2"] });
  const { places, visits } = await food.load();
  expect(places).toMatchObject([place]);
  expect(visits).toMatchObject([visit]);
  expect(visits[0].photos.map((p) => p.file)).toEqual(["superapp-file:1", "superapp-file:2"]);

  await food.save({ visit: { ...visit, rating: null, again: null }, newPhotos: ["superapp-file:3"], gonePhotos: [visits[0].photos[0].id] });
  const [after] = (await food.load()).visits;
  expect(after).toMatchObject({ rating: null, again: null, createdAt: visits[0].createdAt });
  expect(after.photos.map((p) => p.file)).toEqual(["superapp-file:2", "superapp-file:3"]);
  expect(told).toBe(2);
});

test("가게를 지우면 기록도 안 보이고, 되살리면 돌아온다", async () => {
  await food.save({ place, visit });
  await food.save({ visit: { ...visit, id: "w", date: "2027-02-01" } });
  expect((await food.load()).visits.map((v) => v.id)).toEqual(["w", "v"]);
  await food.removePlace("p");
  expect(await food.load()).toEqual({ places: [], visits: [] });
  await food.restorePlace("p");
  await food.removeVisit("w");
  expect((await food.load()).visits.map((v) => v.id)).toEqual(["v"]);
  await food.restoreVisit("w");
  expect((await food.load()).visits).toHaveLength(2);
});

test("저장은 구독자가 다시 읽은 뒤에 끝나고, 읽지 못해도 저장은 된다", async () => {
  let seen: string[] = [];
  food.subscribe(async () => {
    await new Promise((done) => setTimeout(done, 20));
    seen = (await food.load()).places.map((p) => p.id);
  });
  food.subscribe(() => Promise.reject(new Error("읽지 못함")));
  await food.save({ place });
  expect(seen).toEqual(["p"]);
});
