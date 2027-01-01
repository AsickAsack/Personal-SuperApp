import { expect, test } from "vitest";
import type { Work } from "@/data/reviews";
import { cleaned, emptyWork, excerpt, NO_FILTER, period, pick, problemOf, tally } from "./model";

const work = (title: string, patch: Partial<Work> = {}): Work => ({ ...emptyWork("game"), title, endedOn: null, photos: [], createdAt: Date.parse("2026-01-01T00:00:00Z"), ...patch });

test("고르고 정렬한다. 적은 글 어디에서든 찾는다", () => {
  const all = [
    work("가 게임", { endedOn: "2027-01-01", rating: 6, source: "스팀", good: "보스전이 짜릿했다" }),
    work("나 게임", { startedOn: "2027-01-05", status: "doing", rating: 9, source: "모바일" }),
    work("다 게임", { category: "퍼즐" }),
  ];
  const titles = (patch: object) => pick(all, { ...NO_FILTER, ...patch }).map((w) => w.title[0]).join("");
  expect(titles({})).toBe("나가다");
  expect(titles({ sort: "rating" })).toBe("나가다");
  expect(titles({ sort: "title" })).toBe("가나다");
  expect(titles({ source: "스팀" })).toBe("가");
  expect(titles({ category: "퍼즐" })).toBe("다");
  expect(titles({ status: "doing" })).toBe("나");
  expect(titles({ query: "보스 짜릿" })).toBe("가");
});

test("정해 둔 순서대로 세고, 직접 적은 것은 뒤에 둔다", () => {
  const all = ["직접", "모바일", "스팀", "모바일", ""].map((source) => work("x", { source }));
  expect(tally(all, "source", ["스팀", "모바일"])).toEqual([["스팀", 1], ["모바일", 2], ["직접", 1]]);
});

test("저장할 때 글을 다듬고, 하는 중이면 끝낸 날을 비운다", () => {
  const draft = { ...emptyWork("book"), title: " 책 ", status: "doing" as const, endedOn: "2027-01-01", body: "\n글\n" };
  expect(cleaned(draft)).toMatchObject({ title: "책", endedOn: null, body: "글" });
  expect(problemOf({ ...draft, title: " " })).toBe("책 제목을 적어 주세요.");
  const late = { ...draft, startedOn: "2027-01-02" };
  expect(problemOf(late)).toBeNull();
  expect(problemOf({ ...late, status: "done" })).toBe("다 읽은 날이 읽기 시작한 날보다 빠릅니다.");
});

test("기간과 검색 결과의 앞뒤 글", () => {
  expect(period({ startedOn: "2020-01-01", endedOn: null })).toMatch(/2020.*부터$/);
  expect(period({ startedOn: "2020-01-01", endedOn: "2020-01-01" })).not.toContain("~");
  const long = work("x", { body: `${"앞".repeat(50)} 찾을말 뒤` });
  expect(excerpt(long, "찾을말")).toMatch(/^…앞+ 찾을말 뒤$/);
  expect(excerpt(long, "ㅊㅇㅁ")).toMatch(/^앞/);
});
