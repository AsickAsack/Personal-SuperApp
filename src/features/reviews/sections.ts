import { BookOpen, Clapperboard, Gamepad2, Utensils, type LucideIcon } from "lucide-react";
import { navigate, useRoute } from "@/app/router";

export type SectionId = "food" | "game" | "watch" | "book";
/** 리뷰 안의 종류. 종류를 더하려면 여기에 넣고, 맛집처럼 따로 만들 것이 아니면 works/kinds.ts에 칸을 적는다. */
export const SECTIONS: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "food", label: "맛집", icon: Utensils },
  { id: "game", label: "게임", icon: Gamepad2 },
  { id: "watch", label: "영화·드라마", icon: Clapperboard },
  { id: "book", label: "책", icon: BookOpen },
];

const LAST = "reviews-last-section";
const find = (id: string | null | undefined) => SECTIONS.find((s) => s.id === id);

/** 주소의 둘째 칸이 종류다. 없으면 마지막에 보던 종류를 연다. */
export function useSection() {
  const { params } = useRoute();
  const section = find(params[0]) ?? find(localStorage.getItem(LAST)) ?? SECTIONS[0];
  return { section: section.id, params: params.slice(1) };
}
export const rememberSection = (id: SectionId) => localStorage.setItem(LAST, id);
export const openSection = (id: SectionId, ...params: string[]) => navigate("reviews", id, ...params);
