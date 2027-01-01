/** 배경에 옅게 깔리는 무늬. 48x48 칸에 그린 SVG path 하나 */
export const MOTIFS = [
  { id: "dot", label: "점", path: "M12 9a3 3 0 1 0 .1 0zM36 33a3 3 0 1 0 .1 0z" },
  { id: "heart", label: "하트", path: "M12 11c-2-3-8-2-8 3 0 4 5 7 8 9 3-2 8-5 8-9 0-5-6-6-8-3zM36 35c-2-3-8-2-8 3 0 4 5 7 8 9 3-2 8-5 8-9 0-5-6-6-8-3z" },
  { id: "star", label: "별", path: "M12 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM36 28l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" },
  { id: "drop", label: "물방울", path: "M12 4c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12zM36 28c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" },
  { id: "leaf", label: "나뭇잎", path: "M6 20C4 10 11 5 20 5c1 9-4 16-14 15zM30 44c-2-10 5-15 14-15 1 9-4 16-14 15z" },
] as const;
export type MotifId = (typeof MOTIFS)[number]["id"];

/** 사용자가 이미지를 넣어 만든 테마 */
export interface CharacterTheme {
  id: string;
  name: string;
  /** 저장된 파일 주소(superapp-file:...) */
  image: string;
  /** 화면 전체 색의 기준 색상(oklch, 0~360). 나머지 색은 theme.css가 계산한다. */
  hue: number;
  motif: MotifId;
}

export const motifUrl = (id: MotifId) => {
  const { path } = MOTIFS.find((m) => m.id === id)!;
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><path d="${path}"/></svg>`)}")`;
};

/** 저장된 목록을 읽는다. 깨진 항목은 버리고 나머지는 살린다. */
export function parseThemes(json: string | null): CharacterTheme[] {
  try {
    const list: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(list) ? list.filter(isTheme) : [];
  } catch {
    return [];
  }
}
function isTheme(value: Partial<CharacterTheme> | null): value is CharacterTheme {
  return !!value && [value.id, value.name, value.image].every((v) => typeof v === "string") && Number.isFinite(value.hue) && MOTIFS.some((m) => m.id === value.motif);
}
