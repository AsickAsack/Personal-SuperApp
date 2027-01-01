import { createElement } from "react";
import type { SearchProvider } from "@/app/search";
import { score } from "../score";
import { openSection, SECTIONS } from "../sections";
import { WORK_KINDS } from "./kinds";
import { excerpt, matches } from "./model";

export const searchWorks: SearchProvider = async (query, { reviews }) => {
  if (!query.trim()) return [];
  const found = (await reviews.load()).filter((w) => w.kind in WORK_KINDS && matches(w, query));
  return found.slice(0, 20).map((w) => ({
    id: w.id,
    title: w.title,
    snippet: excerpt(w, query),
    meta: [w.creator || w.source || WORK_KINDS[w.kind].name, w.rating !== null && `★ ${score(w.rating)}`].filter(Boolean).join(" "),
    icon: createElement(SECTIONS.find((s) => s.id === w.kind)!.icon),
    open: () => openSection(w.kind, w.id),
  }));
};
