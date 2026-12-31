const LEAD = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const VOWEL = [..."ㅏㅐㅑㅒㅓㅔㅕㅖㅗ", "ㅗㅏ", "ㅗㅐ", "ㅗㅣ", ..."ㅛㅜ", "ㅜㅓ", "ㅜㅔ", "ㅜㅣ", ..."ㅠㅡ", "ㅡㅣ", "ㅣ"];
const TAIL = ["", ..."ㄱㄲ", "ㄱㅅ", "ㄴ", "ㄴㅈ", "ㄴㅎ", ..."ㄷㄹ", "ㄹㄱ", "ㄹㅁ", "ㄹㅂ", "ㄹㅅ", "ㄹㅌ", "ㄹㅍ", "ㄹㅎ", ..."ㅁㅂ", "ㅂㅅ", ..."ㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];
const COMPOUND: Record<string, string> = {
  ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ", ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ",
  ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ",
};

/** 글자를 입력 순서대로 자모로 푼다. "첵"과 "체크"를 조합 도중에도 비교할 수 있다. */
export function toJamo(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFC").toLowerCase()) {
    const code = ch.charCodeAt(0) - 0xac00;
    if (code >= 0 && code < 11172) {
      out += LEAD[Math.floor(code / 588)] + VOWEL[Math.floor((code % 588) / 28)] + TAIL[code % 28];
    } else if (!/\s/.test(ch)) {
      out += COMPOUND[ch] ?? ch;
    }
  }
  return out;
}

const initials = (text: string) =>
  [...text.normalize("NFC")]
    .map((ch) => {
      const code = ch.charCodeAt(0) - 0xac00;
      return code >= 0 && code < 11172 ? LEAD[Math.floor(code / 588)] : "";
    })
    .join("");

/** 조합 중인 글자와 초성만 입력한 경우("ㅊㅋ")까지 찾는다. */
export function hangulIncludes(target: string, query: string): boolean {
  const q = query.replace(/\s/g, "");
  if (/^[ㄱ-ㅎ]+$/.test(q) && initials(target).includes(q)) return true;
  return toJamo(target).includes(toJamo(query));
}
