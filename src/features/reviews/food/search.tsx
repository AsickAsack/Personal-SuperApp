import { Utensils } from "lucide-react";
import type { SearchProvider } from "@/app/search";
import { score } from "../score";
import { openSection } from "../sections";
import { matches, summarize } from "./model";

export const searchFood: SearchProvider = async (query, { food }) => {
  if (!query.trim()) return [];
  const found = summarize(await food.load()).filter((p) => matches(p, query));
  return found.slice(0, 20).map(({ place, visits, rating }) => ({
    id: place.id,
    title: place.name,
    snippet: visits.flatMap((v) => [v.menu, v.comment]).filter(Boolean).join(" · "),
    meta: [place.kind, rating !== null && `★ ${score(rating)}`].filter(Boolean).join(" "),
    icon: <Utensils />,
    open: () => openSection("food", "place", place.id),
  }));
};
