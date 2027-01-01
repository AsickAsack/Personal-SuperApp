import { Fragment } from "react";
import { hrefFor } from "@/app/router";
import type { NoteSummary } from "@/data/notes";
import { NoteIcon } from "./NoteIcon";
import { noteTitle, type NoteTree } from "./tree";

export function Breadcrumbs({ tree, note }: { tree?: NoteTree; note: Pick<NoteSummary, "id" | "icon" | "kind" | "title"> }) {
  const ancestors = tree?.ancestors(note.id) ?? [];
  return (
    <nav aria-label="경로" className="flex min-w-0 items-center text-sm text-muted-foreground">
      {(ancestors.length > 3 ? [ancestors[0], undefined, ...ancestors.slice(-2)] : ancestors).map((a, i) => (
        <Fragment key={a?.id ?? i}>
          {a ? (
            <a href={hrefFor("notes", a.id)} className="flex min-w-0 cursor-default items-center gap-1.5 rounded px-1.5 py-0.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
              <NoteIcon icon={a.icon} kind={a.kind} />
              <span className="max-w-40 truncate">{noteTitle(a)}</span>
            </a>
          ) : (
            <span className="px-1">…</span>
          )}
          <span aria-hidden className="text-border">/</span>
        </Fragment>
      ))}
      <span className="flex min-w-0 items-center gap-1.5 px-1.5 text-foreground">
        <NoteIcon icon={note.icon} kind={note.kind} />
        <span className="truncate">{noteTitle(note)}</span>
      </span>
    </nav>
  );
}
