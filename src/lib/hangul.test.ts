import { expect, test } from "vitest";
import { hangulIncludes, toJamo } from "./hangul";

test("체크를 한 글자씩 조합하는 모든 단계에서 찾는다", () => {
  for (const step of ["ㅊ", "체", "쳌", "체크", "체크 리", "체크리슽", "체크리스트"]) {
    expect(hangulIncludes("체크리스트", step), step).toBe(true);
  }
});

test("겹받침이 다음 글자로 넘어가는 중간 상태도 찾는다", () => {
  expect(hangulIncludes("값이", "갑")).toBe(true);
  expect(hangulIncludes("갑시다", "값")).toBe(true);
  expect(toJamo("뷁")).toBe("ㅂㅜㅔㄹㄱ");
});

test("초성, 영문 대소문자, NFD 입력", () => {
  expect(hangulIncludes("체크리스트", "ㅊㅋ")).toBe(true);
  expect(hangulIncludes("Heading 1", "head")).toBe(true);
  expect(hangulIncludes("제목", "제목".normalize("NFD"))).toBe(true);
  expect(hangulIncludes("제목", "표")).toBe(false);
});
