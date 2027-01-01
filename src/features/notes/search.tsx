import { openNote } from "@/app/router";
import type { SearchProvider } from "@/app/search";
import { formatWhen } from "@/lib/formatWhen";
import { NoteIcon } from "./NoteIcon";
import { buildTree, noteTitle } from "./tree";

export const searchNotes: SearchProvider = async (query, { notes }) => {
  const hits = query.trim()
    ? await notes.search(query, 30)
    : await notes.list().then((list) => {
        const tree = buildTree(list);
        return list
          .filter((n) => !tree.isTrashed(n.id))
          .sort((a, b) => b.editedAt - a.editedAt)
          .slice(0, 8)
          .map((n) => ({ ...n, snippet: "" }));
      });
  return hits.map((h) => ({
    id: h.id, title: noteTitle(h), snippet: h.snippet, meta: formatWhen(h.editedAt), icon: <NoteIcon icon={h.icon} />,
    open: () => openNote(h.id),
  }));
};
