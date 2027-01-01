import { expect, test } from "vitest";
import { addMonths, fromWall, toWall } from "@/lib/dates";
import { fromLunar, toLunar } from "@/lib/lunar";
import { holidaysOf } from "@/lib/holidays";
import { layoutBlocks } from "./layout";
import { occurrences } from "@/lib/recurrence";

test("시간대와 서머타임을 지켜 변환한다", () => {
  expect(fromWall("2027-01-05", 9 * 60, "Asia/Seoul")).toBe(Date.UTC(2027, 0, 5, 0, 0));
  for (const day of ["2027-03-13", "2027-03-14", "2027-03-15", "2027-11-07", "2027-11-08"]) {
    expect(toWall(fromWall(day, 9 * 60, "America/New_York"), "America/New_York")).toEqual({ day, minutes: 540 });
  }
  // 새벽 2시 30분이 없는 날
  expect(toWall(fromWall("2027-03-14", 150, "America/New_York"), "America/New_York").minutes).toBe(210);
  expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
  expect(addMonths("2027-01-31", -2)).toBe("2026-11-30");
});

test("음력과 양력을 서로 바꾼다", () => {
  expect(fromLunar(2025, 8, 15)).toBe("2025-10-06"); // 윤6월이 있는 해
  expect(fromLunar(2027, 1, 1)).toBe("2027-02-07");
  expect(toLunar("2025-08-10")).toEqual({ month: 6, day: 17, leap: true });
});

test("공휴일과 대체공휴일", () => {
  const y2025 = holidaysOf(2025);
  expect(y2025.get("2025-05-05")).toBe("어린이날, 부처님오신날");
  expect(y2025.get("2025-05-06")).toMatch("대체공휴일");
  expect(y2025.get("2025-10-08")).toMatch("대체공휴일");
  expect(y2025.has("2025-07-17")).toBe(false);
  const y2026 = holidaysOf(2026);
  expect(y2026.get("2026-03-02")).toMatch("대체공휴일");
  expect(y2026.get("2026-05-25")).toMatch("대체공휴일");
  expect(y2026.get("2026-08-17")).toMatch("대체공휴일");
  expect(y2026.get("2026-10-05")).toMatch("대체공휴일");
  expect(y2026.has("2026-09-28")).toBe(false); // 추석 연휴의 토요일은 대체하지 않는다
  const y2027 = holidaysOf(2027);
  expect(y2027.get("2027-02-09")).toMatch("대체공휴일(설날)");
  expect(y2027.get("2027-05-03")).toMatch("대체공휴일(노동절)");
  expect(y2027.get("2027-07-19")).toMatch("대체공휴일(제헌절)");
});

test("반복 규칙", () => {
  const all = (rule: Parameters<typeof occurrences>[0], start: string, to: string) => occurrences(rule, start, start, to);
  expect(all({ freq: "weekly", interval: 2, byDay: [1, 3] }, "2027-01-06", "2027-01-31")).toEqual([
    "2027-01-06", "2027-01-18", "2027-01-20",
  ]);
  expect(all({ freq: "monthly", interval: 1 }, "2027-01-31", "2027-05-31")).toEqual([
    "2027-01-31", "2027-03-31", "2027-05-31",
  ]);
  expect(all({ freq: "monthly", interval: 1, byWeekday: true }, "2027-01-19", "2027-03-31")).toEqual([
    "2027-01-19", "2027-02-16", "2027-03-16",
  ]);
  expect(all({ freq: "monthly", interval: 1, byWeekday: true }, "2027-01-29", "2027-03-31")).toEqual([
    "2027-01-29", "2027-02-26", "2027-03-26",
  ]);
  expect(all({ freq: "yearly", interval: 1 }, "2024-02-29", "2032-12-31")).toEqual(["2024-02-29", "2028-02-29", "2032-02-29"]);
  expect(all({ freq: "daily", interval: 1, count: 3 }, "2027-01-01", "2027-02-01")).toHaveLength(3);
  // 중간부터 봐도 간격과 횟수가 어긋나지 않는다
  expect(occurrences({ freq: "daily", interval: 3 }, "2027-01-01", "2027-01-05", "2027-01-11")).toEqual(["2027-01-07", "2027-01-10"]);
  expect(occurrences({ freq: "weekly", interval: 1, count: 2 }, "2027-01-01", "2027-01-10", "2027-03-01")).toEqual([]);
  // 음력 12월 생일은 해를 넘긴다
  expect(all({ freq: "lunar", interval: 1 }, "2027-01-05", "2029-02-28").map((d) => toLunar(d))).toEqual(
    Array(3).fill({ month: 11, day: 28, leap: false }),
  );
});

test("겹치는 시간만 나란히 놓는다", () => {
  const at = (start: number, end: number) => ({ start, end });
  const blocks = layoutBlocks([at(9, 11), at(10, 12), at(11, 13), at(14, 15)]);
  expect(blocks.map((b) => [b.item.start, b.column, b.columns])).toEqual([[9, 0, 2], [10, 1, 2], [11, 0, 2], [14, 0, 1]]);
});
