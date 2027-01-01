import { LayoutGrid, Plus, TextQuote } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { replaceRoute } from "@/app/router";
import { shortcut, useShortcut } from "@/app/shortcut";
import { Exit } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/tooltip";
import type { Status, TextField, Work, WorkKind } from "@/data/reviews";
import { useRemembered } from "@/lib/useRemembered";
import { FilterBar, Pick, SortPick, ViewToggle } from "../FilterBar";
import { ReviewSidebar } from "../ReviewSidebar";
import { openSection, useSection } from "../sections";
import { useLive } from "../useLive";
import { CollectList } from "./CollectList";
import { draftOf, draftOfNew } from "./drafts";
import { WORK_KINDS } from "./kinds";
import { emptyWork, isFiltered, NO_FILTER, pick, SORTS, tally, type Filter } from "./model";
import { WorkDialog, type Editing } from "./WorkDialog";
import { WorkList } from "./WorkList";
import { WorkView } from "./WorkView";

const VIEWS = [
  { id: "list", label: "목록", icon: LayoutGrid },
  { id: "collect", label: "모아 보기", icon: TextQuote },
];

/** 게임, 영화·드라마, 책. 무엇을 적는지는 kinds.ts가 정한다. 주소는 리뷰/종류/(list | collect/칸 | 기록의 id) */
export function WorksPage({ kind: id }: { kind: WorkKind }) {
  const kind = WORK_KINDS[id];
  const { reviews: repo } = useRepos();
  const { params } = useSection();
  const everything = useLive(repo);
  const all = useMemo(() => everything?.filter((w) => w.kind === id), [everything, id]);
  const [filter, setFilter] = useRemembered<Filter>(repo, `filter:${id}`, NO_FILTER);
  const [editing, setEditing] = useState<Editing>();
  const scroll = useRef(0);
  const view = params[0] === "collect" && kind.collect.length ? "collect" : "list";
  const workId = params[0] && !VIEWS.some((v) => v.id === params[0]) ? params[0] : undefined;
  const work = all?.find((w) => w.id === workId);
  const items = useMemo(() => pick(all ?? [], filter), [all, filter]);
  const sources = useMemo(() => tally(all ?? [], "source", kind.source?.options ?? []), [all, kind]);
  const categories = useMemo(() => tally(all ?? [], "category", kind.category.options), [all, kind]);
  const set = (patch: Partial<Filter>) => setFilter((f) => ({ ...f, ...patch }));

  // 지운 기록이나 잘못된 주소면 목록으로 간다.
  useEffect(() => {
    if (all && workId && !work) replaceRoute("reviews", id);
  }, [all, workId, work, id]);

  const add = () => {
    const original = emptyWork(id);
    const draft = draftOfNew(id);
    setEditing({ isNew: true, work: draft ?? original, photos: [], original, recovered: !!draft });
  };
  const edit = ({ photos, createdAt: _, ...original }: Work) => {
    const draft = draftOf(original.id);
    setEditing({ isNew: false, work: draft ?? original, photos, original, recovered: !!draft });
  };
  useShortcut("KeyJ", () => !editing && add());

  const field = kind.collect.find((f) => f === params[1]) ?? kind.collect[0];
  return (
    <>
      <ReviewSidebar
        section={id}
        label={kind.category.label}
        counts={categories}
        selected={workId ? null : filter.category}
        onSelect={(category) => {
          set({ category: filter.category === category && !workId ? null : category });
          if (workId) openSection(id);
        }}
      />
      {work ? (
        <WorkView key={work.id} work={work} onEdit={() => edit(work)} />
      ) : (
        <>
          <PageHeader
            title={kind.name}
            actions={
              <Hint label={`${kind.name} 기록`} shortcut={shortcut("J")}>
                <Button size="sm" onClick={add}>
                  <Plus /> {kind.name} 기록
                </Button>
              </Hint>
            }
          />
          {all?.length === 0 ? (
            <div className="mx-auto w-full max-w-xl px-4 pt-16">
              <h2 className="text-2xl font-semibold tracking-tight">{kind.empty.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{kind.empty.text}</p>
              <Button className="mt-6" onClick={add}>
                첫 {kind.name} 기록하기
              </Button>
            </div>
          ) : (
            all && (
              <>
                <FilterBar label={`${kind.name} 검색`} placeholder="제목과 적은 글 검색" query={filter.query} onQuery={(query) => set({ query })} filtered={isFiltered(filter)} onReset={() => setFilter({ ...NO_FILTER, sort: filter.sort })}>
                  {kind.collect.length > 0 && <ViewToggle label={`${kind.name} 보기`} views={VIEWS} view={view} onSelect={(next) => openSection(id, next)} />}
                  {kind.source && sources.length > 1 && <Pick label={kind.source.all} value={filter.source} options={sources.map(([s]) => [s, s])} onChange={(source) => set({ source })} />}
                  {categories.length > 1 && <Pick label={kind.category.all} value={filter.category} options={categories.map(([c]) => [c, c])} onChange={(category) => set({ category })} />}
                  <Pick label="모든 상태" value={filter.status} options={Object.entries(kind.statuses)} onChange={(status) => set({ status: status as Status | null })} />
                  <SortPick value={filter.sort} options={SORTS} onChange={(sort) => set({ sort })} />
                </FilterBar>
                {items.length === 0 ? (
                  <p className="px-4 pt-10 text-center text-sm text-muted-foreground">조건에 맞는 기록이 없습니다.</p>
                ) : view === "collect" ? (
                  <CollectList key={field} items={items} field={field} fields={kind.collect} onField={(f: TextField) => replaceRoute("reviews", id, "collect", f)} />
                ) : (
                  <WorkList items={items} portrait={kind.portrait} scroll={scroll} />
                )}
              </>
            )
          )}
        </>
      )}
      <Exit>
        {editing && (
          <WorkDialog
            editing={editing}
            used={{ source: sources.map(([s]) => s), category: categories.map(([c]) => c) }}
            onClose={(unsaved) => {
              const last = editing;
              setEditing(undefined);
              if (unsaved) toast("저장하지 않고 닫았습니다.", { action: { label: "이어 쓰기", onClick: () => setEditing({ ...last, work: unsaved, recovered: false }) } });
            }}
            onSaved={(saved) => {
              setEditing(undefined);
              openSection(id, saved);
            }}
          />
        )}
      </Exit>
    </>
  );
}
