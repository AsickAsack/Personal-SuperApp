import { expect, test } from "vitest";
import { parseNotes } from "../src/app/update/notes";
import { plainNotes, sections } from "./changelog.mjs";

test.each(sections())("%s: 바뀐 점은 제목과 짧은 줄로만 적는다", (_, markdown) => {
  for (const line of markdown.split("\n").filter(Boolean)) {
    expect(line, "### 제목이나 - 로 시작한다").toMatch(/^(### |- )\S/);
    expect(line, "다른 마크다운은 쓰지 않는다").not.toMatch(/\*\*|`|\]\(/);
    expect(line.length, `너무 길다: ${line}`).toBeLessThanOrEqual(62);
  }
  const groups = parseNotes(plainNotes(markdown));
  expect(groups.length).toBeGreaterThan(0);
  for (const { title, items } of groups) {
    expect(title).toBeTruthy();
    expect(items.length, `"${title}" 아래에 적은 것이 없다`).toBeGreaterThan(0);
  }
});

test("예전 앱에 그대로 보이는 글에는 기호가 없다", () => {
  expect(plainNotes("### 리뷰\n- 하나\n- 둘\n\n### 지도\n- 셋")).toBe("리뷰\n• 하나\n• 둘\n\n지도\n• 셋");
});
