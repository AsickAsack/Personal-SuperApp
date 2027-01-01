import { expect, test } from "vitest";
import { parseThemes, type CharacterTheme } from "./themes";

const theme: CharacterTheme = { id: "a", name: "나", image: "superapp-file:a", hue: 12, motif: "dot" };

test("저장한 테마를 그대로 읽는다", () => {
  expect(parseThemes(JSON.stringify([theme]))).toEqual([theme]);
});

test("깨진 값은 버리고 나머지는 살린다", () => {
  for (const bad of [null, "{", "null", "{}"]) expect(parseThemes(bad)).toEqual([]);
  expect(parseThemes(JSON.stringify([null, 1, { ...theme, hue: "x" }, { ...theme, motif: "없음" }, theme]))).toEqual([theme]);
});
