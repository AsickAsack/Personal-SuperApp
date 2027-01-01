import type { ComponentType } from "react";
import type { FeatureId } from "@/app/router";
import { Dochi, Dudung, Guumi, Mallang, Poo, Tori } from "./characters";

export interface CharacterTheme {
  id: string;
  /** 캐릭터 이름 */
  name: string;
  /** 고르는 화면에 보이는 한 줄 */
  about: string;
  /** 화면 전체 색의 기준 색상(oklch, 0~360). 나머지 색은 theme.css가 계산한다. */
  hue: number;
  Art: ComponentType;
  /** 배경에 옅게 깔리는 무늬. 48x48 칸에 그린 SVG path 하나 */
  motif: string;
  /** 사이드바에서 하는 말 */
  lines: Record<FeatureId, string>;
}

/** 테마를 더하려면 characters.tsx에 그림을 그리고 여기에 한 칸을 더한다. */
export const CHARACTER_THEMES: CharacterTheme[] = [
  {
    id: "dochi", name: "도치", about: "복숭아를 안은 고슴도치", hue: 12, Art: Dochi,
    motif: "M12 11c-2-3-8-2-8 3 0 4 5 7 8 9 3-2 8-5 8-9 0-5-6-6-8-3zM36 35c-2-3-8-2-8 3 0 4 5 7 8 9 3-2 8-5 8-9 0-5-6-6-8-3z",
    lines: { notes: "오늘 이야기도 들려줘", calendar: "약속은 내가 챙길게", projects: "하나씩 굴러가 보자", ledger: "복숭아 값도 적었어?" },
  },
  {
    id: "guumi", name: "구움이", about: "버터 모자를 쓴 식빵", hue: 78, Art: Guumi,
    motif: "M7 7h10a3 3 0 0 1 2 5v7H5v-7a3 3 0 0 1 2-5zM31 31h10a3 3 0 0 1 2 5v7H29v-7a3 3 0 0 1 2-5z",
    lines: { notes: "생각은 따끈할 때 적기", calendar: "아침은 먹고 나가자", projects: "노릇노릇 진행 중", ledger: "빵값은 꼭 필요한 지출" },
  },
  {
    id: "tori", name: "토리", about: "나뭇잎 깃발을 든 도토리", hue: 140, Art: Tori,
    motif: "M6 20C4 10 11 5 20 5c1 9-4 16-14 15zM30 44c-2-10 5-15 14-15 1 9-4 16-14 15z",
    lines: { notes: "작은 생각도 씨앗이야", calendar: "오늘도 한 뼘 자라자", projects: "차근차근 숲이 될 거야", ledger: "도토리 모으는 중" },
  },
  {
    id: "dudung", name: "두둥", about: "느긋하게 헤엄치는 고래", hue: 238, Art: Dudung,
    motif: "M12 4c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12zM36 28c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z",
    lines: { notes: "깊은 생각, 환영해", calendar: "물 흐르듯 가 보자", projects: "크게 보고 천천히", ledger: "새는 물은 없나 볼까" },
  },
  {
    id: "poo", name: "포오", about: "잠옷 모자를 쓴 꼬마 유령", hue: 298, Art: Poo,
    motif: "M12 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM36 28l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
    lines: { notes: "자기 전에 한 줄만", calendar: "낮잠 시간도 넣어 줘", projects: "졸려도 하나는 끝내자", ledger: "지갑이 가벼워지면 나타나" },
  },
  {
    id: "mallang", name: "말랑", about: "산호 아가미를 가진 도롱뇽", hue: 178, Art: Mallang,
    motif: "M12 6a6 6 0 1 0 .1 0zM36 32a4 4 0 1 0 .1 0zM38 8a2.5 2.5 0 1 0 .1 0z",
    lines: { notes: "말랑한 생각 모으기", calendar: "쉬는 날도 적어 두자", projects: "꼬물꼬물 나아가는 중", ledger: "천천히 모아도 괜찮아" },
  },
];

/** 사용자가 이미지와 색을 고르는 테마 */
export const CUSTOM_ID = "custom";
export const CUSTOM_MOTIF = "M12 9a3 3 0 1 0 .1 0zM36 33a3 3 0 1 0 .1 0z";

export interface CustomTheme {
  /** 저장된 파일 주소(superapp-file:...) */
  image: string;
  hue: number;
}

export const motifUrl = (path: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><path d="${path}"/></svg>`)}")`;

/** 저장된 값이 깨졌거나 없어진 테마를 가리키면 기본 테마(null)로 돌아간다. */
export function resolveTheme(id: string | null, custom: CustomTheme | null): { id: string; hue: number; motif: string } | null {
  if (id === CUSTOM_ID) return custom && { id, hue: custom.hue, motif: CUSTOM_MOTIF };
  return CHARACTER_THEMES.find((t) => t.id === id) ?? null;
}

export function parseCustom(json: string | null): CustomTheme | null {
  try {
    const value = JSON.parse(json ?? "null") as Partial<CustomTheme> | null;
    return value && typeof value.image === "string" && Number.isFinite(value.hue) ? { image: value.image, hue: value.hue! } : null;
  } catch {
    return null;
  }
}
