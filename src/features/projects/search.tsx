import { KanbanSquare, SquareCheckBig } from "lucide-react";
import { navigate } from "@/app/router";
import type { SearchProvider } from "@/app/search";

export const searchProjects: SearchProvider = async (query, { projects }) => {
  const text = query.trim();
  const all = await projects.list();
  const matched = text
    ? all.filter((p) => p.name.toLowerCase().includes(text.normalize("NFC").toLowerCase()))
    : all.filter((p) => !p.archived).slice(0, 4);
  const items = text ? await projects.search(text) : [];
  return [
    ...matched.map((p) => ({ id: p.id, title: p.name || "이름 없음", icon: <KanbanSquare />, open: () => navigate("projects", p.id) })),
    ...items.map((i) => ({
      id: i.id,
      title: i.title || "제목 없음",
      snippet: i.description,
      meta: i.projectName,
      icon: <SquareCheckBig />,
      open: () => navigate("projects", i.projectId, "table", i.id),
    })),
  ];
};
