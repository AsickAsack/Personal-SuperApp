import { expect, test } from "vitest";
import { CHARACTER_THEMES, CUSTOM_ID, parseCustom, resolveTheme } from "./themes";

test("테마 id는 겹치지 않고 예약된 이름을 쓰지 않는다", () => {
  const ids = CHARACTER_THEMES.map((t) => t.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).not.toContain(CUSTOM_ID);
});

test("모르는 테마와 이미지가 없는 내 캐릭터는 기본 테마가 된다", () => {
  expect(resolveTheme(null, null)).toBeNull();
  expect(resolveTheme("없어진 테마", null)).toBeNull();
  expect(resolveTheme(CUSTOM_ID, null)).toBeNull();
  expect(resolveTheme(CUSTOM_ID, { image: "superapp-file:a", hue: 30 })?.hue).toBe(30);
});

test("깨진 저장 값은 버린다", () => {
  for (const bad of [null, "{", "null", "{}", '{"image":1,"hue":2}', '{"image":"a","hue":"b"}']) expect(parseCustom(bad)).toBeNull();
  expect(parseCustom('{"image":"a","hue":12}')).toEqual({ image: "a", hue: 12 });
});
