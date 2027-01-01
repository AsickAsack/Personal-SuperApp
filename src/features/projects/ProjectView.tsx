import { Archive, ArchiveRestore, ArrowRightLeft, ChartNoAxesGantt, FileText, MoreHorizontal, SquareKanban, Table2, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/app/PageHeader";
import { useRepos } from "@/app/context";
import { MoveToSpace, useCanMoveSpace } from "@/app/MoveToSpace";
import { navigate, replaceRoute } from "@/app/router";
import { Exit, Slide } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNoteTree } from "@/features/notes/useNotes";
import { BoardView } from "./BoardView";
import { TextCell } from "./cells";
import { DocsView } from "./DocsView";
import { ItemPanel } from "./ItemPanel";
import { ColorButton, LabelEditor } from "./LabelEditor";
import { indexProject, NO_FILTER } from "./model";
import { StatusBar, TableView } from "./TableView";
import { TimelineView } from "./TimelineView";
import { Toolbar } from "./Toolbar";
import { useProject } from "./useProject";

const VIEWS = [
  { id: "table", label: "표", icon: Table2 },
  { id: "board", label: "보드", icon: SquareKanban },
  { id: "timeline", label: "타임라인", icon: ChartNoAxesGantt },
  { id: "docs", label: "문서", icon: FileText },
] as const;
type View = (typeof VIEWS)[number]["id"];
const LAST_VIEW = "project-view";

/** 주소: projects/<프로젝트>/<보기>/<열린 작업이나 문서> */
export function ProjectView({ id, params }: { id: string; params: string[] }) {
  const { projects: repo } = useRepos();
  const { data: raw, actions } = useProject(id);
  const tree = useNoteTree();
  const [filter, setFilter] = useState(NO_FILTER);
  const [labels, setLabels] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const canMoveSpace = useCanMoveSpace();
  const [moving, setMoving] = useState(false);
  const view: View = VIEWS.find((v) => v.id === (params[0] ?? localStorage.getItem(LAST_VIEW)))?.id ?? "table";
  const openId = params[1];

  // 휴지통에 간 메모는 연결을 남겨 두고 보이지만 않게 한다. 되살리면 다시 나타난다. 완전히 지운 메모도 보이지 않는다.
  const data = useMemo(
    () => raw && { ...raw, notes: raw.notes.filter((n) => !tree || (tree.byId.has(n.noteId) && !tree.isTrashed(n.noteId))) },
    [raw, tree],
  );
  const index = useMemo(() => data && indexProject(data, filter), [data, filter]);
  if (data === undefined) return <PageHeader />;
  if (!data || !index) {
    return (
      <>
        <PageHeader title="프로젝트" />
        <p className="px-6 py-4 text-sm text-muted-foreground">이 프로젝트는 삭제되었거나 이 공간에 없습니다.</p>
      </>
    );
  }
  const { project } = data;
  const go = (next: View, open?: string) => {
    localStorage.setItem(LAST_VIEW, next);
    replaceRoute("projects", id, next, ...(open ? [open] : []));
  };
  const openItem = (itemId: string) => go(view === "docs" ? "table" : view, itemId);
  const item = view === "docs" ? undefined : data.items.find((i) => i.id === openId);
  const common = { data, index, actions, filter, openId: item?.id, onOpen: openItem, onEditLabels: setLabels };
  const roots = data.items.filter((i) => !i.parentId);
  const done = roots.filter(index.isDone).length;

  return (
    <>
      <PageHeader
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="프로젝트 메뉴">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setLabels("status")}>상태 라벨 편집</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.updateProject({ archived: !project.archived })}>
                {project.archived ? <ArchiveRestore /> : <Archive />}
                {project.archived ? "보관에서 꺼내기" : "보관하기"}
              </DropdownMenuItem>
              {canMoveSpace && (
                <DropdownMenuItem onSelect={() => setMoving(true)}>
                  <ArrowRightLeft /> 다른 공간으로 옮기기
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                <Trash2 /> 프로젝트 삭제
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      >
        <ColorButton value={project.color} onChange={(color) => actions.updateProject({ color })} />
        <h1 className="grid min-w-0 text-sm font-semibold">
          <span aria-hidden className="invisible col-start-1 row-start-1 min-w-24 truncate px-1.5 whitespace-pre">{project.name}</span>
          <span className="col-start-1 row-start-1 min-w-0">
            <TextCell label="프로젝트 이름" value={project.name} required onSave={(name) => actions.updateProject({ name })} className="h-7 rounded px-1.5 font-semibold" />
          </span>
        </h1>
        {project.archived && <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">보관됨</span>}
        {roots.length > 0 && (
          <span className="ml-2 flex items-center gap-2 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
            <StatusBar items={roots} data={data} index={index} className="w-32 @max-md/main:hidden" />
            {Math.round((done / roots.length) * 100)}% 완료
          </span>
        )}
      </PageHeader>

      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-3 @max-3xl/main:flex-wrap">
        <Tabs value={view} onValueChange={(v) => go(v as View)}>
          <TabsList>
            {VIEWS.map(({ id: v, label, icon: Icon }) => (
              <TabsTrigger key={v} value={v}>
                <Icon /> {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {view !== "docs" && <Toolbar data={data} filter={filter} onChange={setFilter} />}
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-x-clip">
        <Slide value={VIEWS.findIndex((v) => v.id === view)} className="flex min-w-0 flex-1 flex-col">
          {view === "table" && <TableView {...common} />}
          {view === "board" && <BoardView {...common} />}
          {view === "timeline" && <TimelineView {...common} />}
          {view === "docs" && <DocsView {...common} tree={tree} noteId={openId} onOpenDoc={(noteId) => go("docs", noteId)} />}
        </Slide>
        <Exit>{item && <ItemPanel {...common} item={item} tree={tree} onOpenDoc={(noteId) => navigate("projects", id, "docs", noteId)} onClose={() => go(view)} />}</Exit>
      </div>

      <Exit>{labels && <LabelEditor data={data} actions={actions} target={labels} onClose={() => setLabels(undefined)} />}</Exit>
      <MoveToSpace
        name={moving ? project.name || "이름 없음" : undefined}
        description="작업까지 모두 함께 옮깁니다. 연결한 메모는 이 공간에 남고, 메모도 같은 공간으로 옮기면 연결이 다시 보입니다."
        onMove={async (spaceId) => {
          replaceRoute("projects");
          await repo.moveToSpace(id, spaceId);
        }}
        onClose={() => setMoving(false)}
      />
      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{project.name} 프로젝트를 삭제할까요?</DialogTitle>
            <DialogDescription>작업 {data.items.length}개가 함께 삭제됩니다. 연결한 메모는 메모 화면에 남습니다.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(false)}>
              취소
            </Button>
            <Button variant="destructive" onClick={() => void repo.remove(id).then(() => replaceRoute("projects"))}>
              삭제
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
