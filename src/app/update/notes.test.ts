import { expect, test } from "vitest";
import { parseNotes } from "./notes";

test("안내를 제목과 항목으로 나눈다", () => {
  expect(parseNotes("리뷰\n• 하나\n• 둘\n\n지도\n• 셋")).toEqual([
    { title: "리뷰", items: ["하나", "둘"] },
    { title: "지도", items: ["셋"] },
  ]);
});

test("제목이 없거나 마크다운이 섞인 예전 안내도 기호 없이 보인다", () => {
  expect(parseNotes("- 하나\n- **맛집:** 둘")).toEqual([{ items: ["하나", "맛집: 둘"] }]);
  expect(parseNotes("")).toEqual([]);
});
