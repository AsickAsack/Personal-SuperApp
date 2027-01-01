import { LayoutGrid, Map as MapIcon, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/app/PageHeader";
import { useRepos } from "@/app/context";
import { replaceRoute } from "@/app/router";
import { shortcut, useShortcut } from "@/app/shortcut";
import { Exit } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/tooltip";
import { useRemembered } from "@/lib/useRemembered";
import { FilterBar, Pick, SortPick, ViewToggle } from "../FilterBar";
import { ReviewSidebar } from "../ReviewSidebar";
import { score } from "../score";
import { openSection, useSection } from "../sections";
import { EntryDialog, newEntry, newVisit, type Editing } from "./EntryDialog";
import { isFiltered, KINDS, NO_FILTER, pick, SORTS, WAYS, type Filter, type PlaceSummary } from "./model";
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
  const { params } = useSection();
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
    if (all && placeId && !item) replaceRoute("reviews", "food");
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
      <ReviewSidebar
        section="food"
        label="종류"
        counts={counts}
        selected={placeId ? null : filter.kind}
        onSelect={(kind) => {
          setFilter((f) => ({ ...f, kind: f.kind === kind && !placeId ? null : kind }));
          if (placeId) openSection("food");
        }}
      />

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
                <Filters all={all} filter={filter} onChange={setFilter} view={view} />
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
      <Exit>
        {editing && (
          <EntryDialog
            editing={editing}
            places={all ?? []}
            onClose={() => setEditing(undefined)}
            onSaved={(id) => {
              setEditing(undefined);
              openSection("food", "place", id);
            }}
          />
        )}
      </Exit>
    </>
  );
}

function Filters({ all, filter, onChange, view }: { all: PlaceSummary[]; filter: Filter; onChange: (filter: Filter) => void; view: string }) {
  const set = (patch: Partial<Filter>) => onChange({ ...filter, ...patch });
  const regions = useMemo(() => [...new Set(all.map((p) => p.region).filter(Boolean))].sort(), [all]);
  const kinds = KINDS.filter((k) => all.some((p) => p.place.kind === k));
  return (
    <FilterBar label="맛집 검색" placeholder="가게, 메뉴, 코멘트 검색" query={filter.query} onQuery={(query) => set({ query })} filtered={isFiltered(filter)} onReset={() => onChange({ ...NO_FILTER, sort: filter.sort })}>
      <ViewToggle label="맛집 보기" views={VIEWS} view={view} onSelect={(id) => openSection("food", id)} />
      <Button variant={filter.again ? "secondary" : "outline"} size="sm" aria-pressed={filter.again} className="shrink-0 touch:h-10" onClick={() => set({ again: !filter.again })}>
        또 갈 곳
      </Button>
      {kinds.length > 1 && <Pick label="모든 종류" value={filter.kind} options={kinds.map((k) => [k, k])} onChange={(kind) => set({ kind })} />}
      {regions.length > 1 && <Pick label="모든 지역" value={filter.region} options={regions.map((r) => [r, r])} onChange={(region) => set({ region })} />}
      <Pick label="매장과 배달" value={filter.way} options={Object.entries(WAYS)} onChange={(way) => set({ way: way as Filter["way"] })} />
      <SortPick value={filter.sort} options={SORTS} onChange={(sort) => set({ sort })} />
    </FilterBar>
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
