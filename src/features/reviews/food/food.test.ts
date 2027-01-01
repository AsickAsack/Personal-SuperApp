import { expect, test } from "vitest";
import type { Place, Visit } from "@/data/food";
import { linkLabel, NO_FILTER, parseShared, pick, regionOf, summarize } from "./model";

const place = (id: string, patch: Partial<Place> = {}): Place => ({ id, name: id, kind: "", address: "", lat: null, lng: null, mapUrl: "", createdAt: 1, ...patch });
const visit = (placeId: string, date: string, patch: Partial<Visit> = {}): Visit => ({ id: placeId + date, placeId, date, way: "dine", menu: "", rating: null, comment: "", amount: null, again: null, photos: [], createdAt: 1, ...patch });

test("평균 별점, 또 갈지, 대표 사진은 기록에서 계산한다", () => {
  const visits = [
    visit("a", "2027-01-03", { way: "delivery", comment: "식었다" }),
    visit("a", "2027-01-02", { rating: 10, again: true, photos: [{ id: "p", file: "f" }] }),
    visit("a", "2027-01-01", { rating: 7, again: false }),
  ];
  const [a, b] = summarize({ places: [place("a", { address: "서울특별시 마포구 어느길 1" }), place("b")], visits });
  expect(a).toMatchObject({ rating: 8.5, again: true, lastDate: "2027-01-03", ways: ["dine", "delivery"], region: "서울 마포구", cover: { id: "p" } });
  expect(b).toMatchObject({ rating: null, again: null, lastDate: null, visits: [], region: "" });
});

test("고르고 정렬한다. 메뉴와 코멘트, 초성으로도 찾는다", () => {
  const all = summarize({
    places: [place("국밥집", { kind: "한식" }), place("피자집", { kind: "피자" }), place("분식집", { kind: "한식" })],
    visits: [visit("피자집", "2027-01-05", { rating: 6, menu: "고구마 피자", way: "delivery" }), visit("국밥집", "2027-01-04", { rating: 9, again: true }), visit("국밥집", "2027-01-01")],
  });
  const names = (patch: object) => pick(all, { ...NO_FILTER, ...patch }).map((p) => p.place.name);
  expect(names({})).toEqual(["피자집", "국밥집", "분식집"]);
  expect(names({ sort: "rating" })).toEqual(["국밥집", "피자집", "분식집"]);
  expect(names({ sort: "count" })).toEqual(["국밥집", "피자집", "분식집"]);
  expect(names({ kind: "한식" })).toEqual(["국밥집", "분식집"]);
  expect(names({ way: "delivery" })).toEqual(["피자집"]);
  expect(names({ again: true })).toEqual(["국밥집"]);
  expect(names({ query: "고구마" })).toEqual(["피자집"]);
  expect(names({ query: "ㄱㅂ" })).toEqual(["국밥집"]);
});

test("주소에서 지역을 읽는다", () => {
  expect(["서울 마포구 어느길 1", "경기도 성남시 분당구", "충청북도 청주시", "세종특별자치시 어느로", "마포구 어느동", "우리 집 앞", ""].map(regionOf)).toEqual([
    "서울 마포구", "경기 성남시", "충북 청주시", "세종", "마포구", "", "",
  ]);
});

test("지도 앱이 공유한 글에서 이름, 주소, 링크를 가려낸다", () => {
  const mapUrl = "https://naver.me/abc123";
  expect(parseShared(`[네이버 지도]\n어느식당 본점\n서울 마포구 어느길 1 1층\n${mapUrl}`)).toEqual({ name: "어느식당 본점", address: "서울 마포구 어느길 1 1층", mapUrl });
  expect(parseShared(`[네이버지도] 어느식당 ${mapUrl}`)).toEqual({ name: "어느식당", address: "", mapUrl });
  expect(parseShared("어느식당\nhttps://maps.app.goo.gl/abc")).toEqual({ name: "어느식당", address: "", mapUrl: "https://maps.app.goo.gl/abc" });
  expect(parseShared(mapUrl)).toEqual({ name: "", address: "", mapUrl });
});

test("링크가 어느 지도인지 안다", () => {
  expect(["https://naver.me/a", "https://map.naver.com/p/1", "https://kko.to/a", "https://maps.app.goo.gl/a", "https://example.com/naver.com"].map(linkLabel)).toEqual(["네이버 지도", "네이버 지도", "카카오맵", "구글 지도", "링크"]);
});
