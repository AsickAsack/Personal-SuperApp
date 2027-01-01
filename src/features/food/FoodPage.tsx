import { LayoutGrid, Map as MapIcon, Plus, RotateCcw, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/app/PageHeader";
import { useRepos } from "@/app/context";
import { navigate, replaceRoute, useRoute } from "@/app/router";
import { shortcut, useShortcut } from "@/app/shortcut";
import { SidebarHeading, SidebarItem, SidebarPanel } from "@/app/Sidebar";
import { ViewBar } from "@/app/ViewBar";
import { Exit } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Hint } from "@/components/ui/tooltip";
import { useRemembered } from "@/lib/useRemembered";
import { EntryDialog, newEntry, newVisit, type Editing } from "./EntryDialog";
import { isFiltered, KINDS, NO_FILTER, pick, score, SORTS, WAYS, type Filter, type PlaceSummary } from "./model";
import { FoodMap } from "./parts";
import { PlaceList, PlaceRow } from "./PlaceList";
import { PlaceView } from "./PlaceView";
import { clearWaitingPlace, useWaitingPlace } from "./shared";
import { useFood } from "./useFood";

const VIEWS = [
  { id: "list", label: "목록", icon: LayoutGrid },
  { id: "map", label: "지도", icon: MapIcon },
];

export function FoodPage() {
  const { food: repo } = useRepos();
  const { params } = useRoute();
  const all = useFood();
  const [filter, setFilter] = useRemembered<Filter>(repo, "filter", NO_FILTER);
  const [editing, setEditing] = useState<Editing>();
  const scroll = useRef(0);
  const view = params[0] === "map" ? "map" : "list";
  const placeId = params[0] === "place" ? params[1] : undefined;
  const item = all?.find((p) => p.place.id === placeId);
  const items = useMemo(() => pick(all ?? [], filter), [all, filter]);
  useShortcut("KeyJ", () => setEditing((now) => now ?? newEntry()));

  // 지운 가게나 잘못된 주소면 목록으로 간다.
  useEffect(() => {
    if (all && placeId && !item) replaceRoute("food");
  }, [all, placeId, item]);

  // 지도 앱에서 공유해 온 가게. 같은 링크의 가게가 있으면 거기에 기록을 더한다. 열려 있는 폼이 있으면 폼이 가져간다.
  const waiting = useWaitingPlace();
  useEffect(() => {
    if (!waiting || !all || editing) return;
    const known = waiting.mapUrl ? all.find((p) => p.place.mapUrl === waiting.mapUrl) : undefined;
    setEditing(known ? newVisit(known) : newEntry(waiting));
    clearWaitingPlace();
  }, [waiting, all, editing]);

  const counts = useMemo(() => {
    const found = new Map<string, number>();
    for (const { place } of all ?? []) if (place.kind) found.set(place.kind, (found.get(place.kind) ?? 0) + 1);
    return [...found].sort(([a], [b]) => KINDS.indexOf(a) - KINDS.indexOf(b));
  }, [all]);

  const add = (
    <Hint label="맛집 기록" shortcut={shortcut("J")}>
      <Button size="sm" onClick={() => setEditing(newEntry())}>
        <Plus /> 맛집 기록
      </Button>
    </Hint>
  );
  return (
    <>
      <SidebarPanel>
        <div className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <SidebarItem key={id} active={!placeId && view === id} onClick={() => navigate("food", id)}>
              <Icon className="text-muted-foreground" />
              {label}
            </SidebarItem>
          ))}
          {counts.length > 0 && (
            <div role="group" aria-label="종류" className="mt-4 flex flex-col gap-px">
              <SidebarHeading>종류</SidebarHeading>
              {counts.map(([kind, count]) => (
                <SidebarItem
                  key={kind}
                  active={!placeId && filter.kind === kind}
                  onClick={() => {
                    setFilter((f) => ({ ...f, kind: f.kind === kind && !placeId ? null : kind }));
                    if (placeId) navigate("food", "list");
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{kind}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                </SidebarItem>
              ))}
            </div>
          )}
        </div>
      </SidebarPanel>

      {item ? (
        <PlaceView key={item.place.id} item={item} onEdit={setEditing} />
      ) : (
        <>
          <PageHeader title="맛집" actions={add} />
          {all?.length === 0 ? (
            <div className="mx-auto w-full max-w-xl px-4 pt-16">
              <h2 className="text-2xl font-semibold tracking-tight">먹은 곳을 적어 두세요</h2>
              <p className="mt-2 text-sm text-muted-foreground">별점과 사진, 코멘트를 남기면 가게마다 기록이 쌓입니다. 배달도 똑같이 적고, 위치는 넣고 싶을 때만 넣으면 됩니다.</p>
              <Button className="mt-6" onClick={() => setEditing(newEntry())}>
                첫 맛집 기록하기
              </Button>
            </div>
          ) : (
            all && (
              <>
                <FilterBar all={all} filter={filter} onChange={setFilter} />
                {view === "map" ? (
                  <MapPane items={items} />
                ) : items.length ? (
                  <PlaceList items={items} scroll={scroll} />
                ) : (
                  <p className="px-4 pt-10 text-center text-sm text-muted-foreground">조건에 맞는 가게가 없습니다.</p>
                )}
              </>
            )
          )}
        </>
      )}
      <ViewBar name="맛집" views={VIEWS} view={placeId ? "" : view} onSelect={(id) => navigate("food", id)} />
      <Exit>
        {editing && (
          <EntryDialog
            editing={editing}
            places={all ?? []}
            onClose={() => setEditing(undefined)}
            onSaved={(id) => {
              setEditing(undefined);
              navigate("food", "place", id);
            }}
          />
        )}
      </Exit>
    </>
  );
}

const ALL = "all";
function Pick({ label, value, options, onChange }: { label: string; value: string | null; options: [value: string, label: string][]; onChange: (value: string | null) => void }) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger aria-label={label} className="w-auto shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}</SelectItem>
        {options.map(([id, name]) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function FilterBar({ all, filter, onChange }: { all: PlaceSummary[]; filter: Filter; onChange: (filter: Filter) => void }) {
  const set = (patch: Partial<Filter>) => onChange({ ...filter, ...patch });
  const regions = useMemo(() => [...new Set(all.map((p) => p.region).filter(Boolean))].sort(), [all]);
  const kinds = KINDS.filter((k) => all.some((p) => p.place.kind === k));
  return (
    <div className="mx-auto flex w-full max-w-6xl shrink-0 flex-wrap items-center gap-2 px-4 pt-3 pb-3 @3xl/main:px-8">
      <div className="relative min-w-48 flex-1 @max-2xl/main:basis-full">
        <Search aria-hidden className="absolute inset-y-0 left-2.5 my-auto size-4 text-muted-foreground" />
        <Input type="search" aria-label="맛집 검색" placeholder="가게, 메뉴, 코멘트 검색" value={filter.query} onChange={(e) => set({ query: e.target.value })} className="pl-8" />
      </div>
      <div className="flex min-w-0 items-center gap-2 overflow-x-auto [scrollbar-width:none] @max-2xl/main:-mx-4 @max-2xl/main:basis-[calc(100%+2rem)] @max-2xl/main:px-4">
        <Button variant={filter.again ? "secondary" : "outline"} size="sm" aria-pressed={filter.again} className="shrink-0 touch:h-10" onClick={() => set({ again: !filter.again })}>
          또 갈 곳
        </Button>
        {kinds.length > 1 && <Pick label="모든 종류" value={filter.kind} options={kinds.map((k) => [k, k])} onChange={(kind) => set({ kind })} />}
        {regions.length > 1 && <Pick label="모든 지역" value={filter.region} options={regions.map((r) => [r, r])} onChange={(region) => set({ region })} />}
        <Pick label="매장과 배달" value={filter.way} options={Object.entries(WAYS)} onChange={(way) => set({ way: way as Filter["way"] })} />
        <Select value={filter.sort} onValueChange={(sort) => set({ sort: sort as Filter["sort"] })}>
          <SelectTrigger aria-label="정렬" className="w-auto shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SORTS).map(([id, label]) => (
              <SelectItem key={id} value={id}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isFiltered(filter) && (
          <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground" onClick={() => onChange({ ...NO_FILTER, sort: filter.sort })}>
            <RotateCcw /> 초기화
          </Button>
        )}
      </div>
    </div>
  );
}

function MapPane({ items }: { items: PlaceSummary[] }) {
  const [selected, setSelected] = useState<string>();
  const pins = useMemo(
    () => items.flatMap(({ place, rating }) => (place.lat !== null && place.lng !== null ? [{ id: place.id, name: place.name, text: rating === null ? "" : score(rating), lat: place.lat, lng: place.lng }] : [])),
    [items],
  );
  const chosen = items.find((p) => p.place.id === selected && p.place.lat !== null);
  const without = items.length - pins.length;
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <FoodMap label="맛집 지도" pins={pins} selected={chosen?.place.id} onSelect={setSelected} className="min-h-0 flex-1 border-t" />
      {chosen ? (
        <PlaceRow key={chosen.place.id} item={chosen} className="absolute inset-x-3 bottom-9 mx-auto w-auto max-w-md animate-page border bg-popover shadow-lg hover:bg-popover" />
      ) : (
        without > 0 && <p className="absolute bottom-9 left-1/2 -translate-x-1/2 rounded-full border bg-popover px-3 py-1 text-xs whitespace-nowrap text-muted-foreground shadow-sm">{pins.length ? `위치를 넣지 않은 ${without}곳은 목록에 있습니다.` : "아직 지도에 찍은 가게가 없습니다."}</p>
      )}
    </div>
  );
}
