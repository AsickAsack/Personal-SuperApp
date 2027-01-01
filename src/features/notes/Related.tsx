import { KanbanSquare, SquareCheck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useRepos } from "@/app/context";
import { navigate, openNote } from "@/app/router";
import type { NoteSummary } from "@/data/notes";
import type { NoteBacklink } from "@/data/projects";
import type { NotesEditor } from "./blocks";
import { useTreeContext } from "./context";
import { NoteIcon } from "./NoteIcon";
import { noteTitle } from "./tree";

interface RelatedLink {
  id: string;
  icon: ReactNode;
  title: string;
  /** 제목 옆에 옅게 보이는 정보 */
  detail?: string;
  open: () => void;
}

const fromNote = (n: NoteSummary): RelatedLink => ({ id: n.id, icon: <NoteIcon icon={n.icon} />, title: noteTitle(n), open: () => openNote(n.id) });

/** 본문 아래: 본문에 블록으로 넣지 않은 하위 페이지, 언급한 페이지, 연결된 프로젝트 */
export function Related({ noteId, editor, showProjects }: { noteId: string; editor: NotesEditor; showProjects: boolean }) {
  const { notes } = useRepos();
  const tree = useTreeContext();
  const projects = useLinkedProjects(noteId);
  const [backlinks, setBacklinks] = useState<NoteSummary[]>([]);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let live = true;
    void notes.backlinks(noteId).then((list) => live && setBacklinks(list));
    const ids = new Set<string>();
    editor.forEachBlock((b) => {
      if (b.type === "page") ids.add(b.props.pageId);
      return true;
    });
    setShown(ids);
    return () => void (live = false);
    // tree는 저장할 때마다 바뀌므로 저장 뒤에 다시 모은다.
  }, [tree, notes, noteId, editor]);

  const children = (tree?.children.get(noteId) ?? []).filter((n) => !shown.has(n.id));
  return (
    <div className="space-y-6 px-(--note-pad) pt-8">
      <RelatedLinks title="하위 페이지" links={children.map(fromNote)} />
      {showProjects && <RelatedLinks title="연결된 프로젝트" links={projects.map((link) => fromProject(link, noteId))} />}
      <RelatedLinks title="이 페이지를 언급한 페이지" links={backlinks.map(fromNote)} />
    </div>
  );
}

/** 프로젝트 전체에 연결했으면 그 문서 탭을, 작업에 연결했으면 그 작업을 연다. */
function fromProject({ projectId, projectName, itemId, itemTitle }: NoteBacklink, noteId: string): RelatedLink {
  const project = projectName || "이름 없음";
  return itemId
    ? { id: itemId, icon: <SquareCheck />, title: itemTitle || "이름 없음", detail: project, open: () => navigate("projects", projectId, "table", itemId) }
    : { id: projectId, icon: <KanbanSquare />, title: project, open: () => navigate("projects", projectId, "docs", noteId) };
}

function useLinkedProjects(noteId: string) {
  const { projects } = useRepos();
  const [links, setLinks] = useState<NoteBacklink[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => void projects.linksOf(noteId).then((list) => live && setLinks(list));
    load();
    const stop = projects.subscribe(load);
    return () => {
      live = false;
      stop();
    };
  }, [projects, noteId]);
  return links;
}

function RelatedLinks({ title, links }: { title: string; links: RelatedLink[] }) {
  if (links.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-1 border-t pt-3 text-xs font-medium text-muted-foreground">{title}</h2>
      {links.map((link) => (
        <button
          key={link.id}
          type="button"
          onClick={link.open}
          className="flex h-8 touch:h-10 w-full items-center gap-2 rounded-md px-1 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground"
        >
          {link.icon}
          <span className="truncate">{link.title}</span>{" "}
          {link.detail && <span className="shrink-0 text-xs text-muted-foreground">{link.detail}</span>}
        </button>
      ))}
    </section>
  );
}
