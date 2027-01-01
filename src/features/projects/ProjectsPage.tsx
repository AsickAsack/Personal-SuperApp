import { ChevronRight, LayoutDashboard, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeader } from "@/app/PageHeader";
import { SidebarHeading, SidebarItem, SidebarPanel } from "@/app/Sidebar";
import { useRepos } from "@/app/context";
import { navigate, useRoute } from "@/app/router";
import { ColorPicker } from "@/components/ColorPicker";
import { Collapse, Exit } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ProjectSummary, ProjectTask } from "@/data/projects";
import { addDays, diffDays, formatDay, startOfWeek, today } from "@/lib/dates";
import { TAG_COLORS, tagSolid, tagStyle, type TagColor } from "@/lib/tagColors";
import { useRemembered } from "@/lib/useRemembered";
import { cn } from "@/lib/utils";
import { PRIORITIES } from "./model";
import { ProjectView } from "./ProjectView";

export function ProjectsPage() {
  const { projects: repo } = useRepos();
  const [id, ...params] = useRoute().params;
  const [list, setList] = useRemembered<ProjectSummary[] | undefined>(repo, "list", undefined);
  const [upcoming, setUpcoming] = useRemembered<ProjectTask[]>(repo, "upcoming", []);
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const [projects, items] = await Promise.all([repo.list(), id ? [] : repo.upcoming(addDays(today(), 14))]);
      if (!live) return;
      setList(projects);
      if (!id) setUpcoming(items);
    };
    void load();
    const stop = repo.subscribe(() => void load());
    return () => {
      live = false;
      stop();
    };
  }, [repo, id, setList, setUpcoming]);

  const active = list?.filter((p) => !p.archived) ?? [];
  const archived = list?.filter((p) => p.archived) ?? [];
  const item = (p: ProjectSummary) => (
    <SidebarItem key={p.id} active={p.id === id} onClick={() => navigate("projects", p.id)}>
      <span className="mx-[3px] size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: tagSolid(p.color) }} />
      <span className="flex-1 truncate">{p.name || "이름 없음"}</span>
      {p.total > p.done && <span className="text-xs text-muted-foreground tabular-nums">{p.total - p.done}</span>}
    </SidebarItem>
  );

  return (
    <>
      <SidebarPanel>
        <div className="flex min-h-0 flex-col gap-px overflow-y-auto">
          <SidebarItem active={!id} onClick={() => navigate("projects")}>
            <LayoutDashboard className="text-muted-foreground" /> 전체 현황
          </SidebarItem>
          <div className="mt-3">
            <SidebarHeading
              action={
                <Button variant="ghost" size="icon-xs" aria-label="새 프로젝트" onClick={() => setCreating(true)}>
                  <Plus />
                </Button>
              }
            >
              프로젝트
            </SidebarHeading>
          </div>
          {active.map(item)}
          {archived.length > 0 && (
            <SidebarItem className="mt-2 text-xs text-muted-foreground" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
              <ChevronRight className={cn("transition-transform", showArchived && "rotate-90")} /> 보관함 {archived.length}
            </SidebarItem>
          )}
          <Collapse open={showArchived}>
            <div className="flex flex-col gap-px">{archived.map(item)}</div>
          </Collapse>
        </div>
      </SidebarPanel>

      {id ? (
        <ProjectView key={id} id={id} params={params} />
      ) : (
        <>
          <PageHeader
            title="전체 현황"
            actions={
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus /> 새 프로젝트
              </Button>
            }
          />
          {list && <Overview projects={active} upcoming={upcoming} />}
        </>
      )}
      <Exit>{creating && <NewProject used={active.map((p) => p.color)} onClose={() => setCreating(false)} />}</Exit>
    </>
  );
}

function Overview({ projects, upcoming }: { projects: ProjectSummary[]; upcoming: ProjectTask[] }) {
  if (!projects.length) {
    return <p className="px-6 py-4 text-sm text-muted-foreground">아직 프로젝트가 없습니다. 오른쪽 위의 새 프로젝트 버튼으로 첫 프로젝트를 만드세요.</p>;
  }
  const now = today();
  const weekEnd = addDays(startOfWeek(now), 7); // 다가오는 일요일까지
  const sections = [
    { label: "지난 마감", items: upcoming.filter((i) => i.dueDate! < now), overdue: true },
    { label: "오늘", items: upcoming.filter((i) => i.dueDate === now) },
    { label: "이번 주", items: upcoming.filter((i) => i.dueDate! > now && i.dueDate! <= weekEnd) },
    { label: "다음 2주 안", items: upcoming.filter((i) => i.dueDate! > weekEnd && i.dueDate! > now) },
  ].filter((s) => s.items.length);

  return (
    <div className="min-h-0 flex-1 animate-page overflow-y-auto px-4.5 pt-2 pb-10">
      <div className="stagger grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
        {projects.map((p) => {
          const percent = p.total ? Math.round((p.done / p.total) * 100) : 0;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => navigate("projects", p.id)}
              className="flex flex-col gap-3 rounded-lg border bg-card p-4 text-left transition-all duration-200 ease-soft outline-none hover:-translate-y-0.5 hover:border-ring/50 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex w-full items-center gap-2 font-medium">
                <span className="size-3 shrink-0 rounded-[4px]" style={{ backgroundColor: tagSolid(p.color) }} />
                <span className="truncate">{p.name || "이름 없음"}</span>
              </span>
              <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <span className="block h-full animate-grow rounded-full transition-[width] duration-300" style={{ width: `${percent}%`, backgroundColor: tagSolid(p.color) }} />
              </span>
              <span className="flex w-full justify-between text-xs text-muted-foreground tabular-nums">
                {p.total ? `작업 ${p.total}개 중 ${p.done}개 완료` : "작업 없음"}
                {p.overdue > 0 && <span className="text-destructive">마감 지남 {p.overdue}</span>}
              </span>
            </button>
          );
        })}
      </div>

      <h2 className="mt-9 mb-1 text-sm font-semibold">다가오는 마감</h2>
      {!sections.length && <p className="text-sm text-muted-foreground">2주 안에 마감인 작업이 없습니다.</p>}
      {sections.map((s) => (
        <section key={s.label} className="mt-4">
          <h3 className={cn("mb-1 text-xs font-medium text-muted-foreground", s.overdue && "text-destructive")}>
            {s.label} {s.items.length}
          </h3>
          <ul className="divide-y rounded-lg border">
            {s.items.map((i) => {
              const priority = PRIORITIES.find((p) => p.value === i.priority);
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => navigate("projects", i.projectId, "table", i.id)}
                    className="grid h-10 touch:h-11 w-full grid-cols-[1fr_auto] items-center gap-3 px-3 text-left text-sm outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset @xl/main:grid-cols-[minmax(0,1fr)_10rem_5rem_4rem_9rem]"
                  >
                    <span className="truncate font-medium">{i.title || "제목 없음"}</span>
                    <span className="flex min-w-0 items-center gap-2 text-muted-foreground @max-xl/main:hidden">
                      <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: tagSolid(i.projectColor) }} />
                      <span className="truncate">{i.projectName}</span>
                    </span>
                    <span className="@max-xl/main:hidden">{i.statusColor && <Pill color={i.statusColor}>{i.statusName}</Pill>}</span>
                    <span className="@max-xl/main:hidden">{priority && <Pill color={priority.color}>{priority.label}</Pill>}</span>
                    <span className={cn("text-right text-xs text-muted-foreground tabular-nums", s.overdue && "text-destructive")}>
                      {s.overdue ? `${diffDays(i.dueDate!, now)}일 지남` : formatDay(i.dueDate!)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

const Pill = ({ color, children }: { color: TagColor; children: React.ReactNode }) => (
  <span className="block w-fit max-w-full truncate rounded px-1.5 py-0.5 text-xs font-medium" style={tagStyle(color)}>
    {children}
  </span>
);

function NewProject({ used, onClose }: { used: TagColor[]; onClose: () => void }) {
  const { projects: repo } = useRepos();
  const [name, setName] = useState("");
  const [color, setColor] = useState<TagColor>(() => TAG_COLORS.find((c) => c !== "gray" && !used.includes(c)) ?? "teal");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            void repo.create(name.trim().normalize("NFC"), color).then((id) => navigate("projects", id));
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>새 프로젝트</DialogTitle>
            <DialogDescription>기본 상태와 묶음 두 개가 함께 만들어지며, 나중에 모두 바꿀 수 있습니다.</DialogDescription>
          </DialogHeader>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 이사 준비" aria-label="프로젝트 이름" />
          <ColorPicker value={color} onChange={setColor} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              만들기
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
