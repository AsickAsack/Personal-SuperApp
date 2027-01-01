import { ChevronLeft, ExternalLink, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { navigate } from "@/app/router";
import { ImageList } from "@/components/images";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Visit } from "@/data/food";
import { formatDay, today } from "@/lib/dates";
import { won } from "@/lib/money";
import { openExternal } from "@/lib/openExternal";
import { newVisit, type Editing } from "./EntryDialog";
import { againLabel, linkLabel, naverSearch, score, WAYS, type PlaceSummary } from "./model";
import { FoodMap } from "./parts";
import { Stars } from "./Stars";

/** 가게 하나와 그동안 먹은 기록 */
export function PlaceView({ item, onEdit }: { item: PlaceSummary; onEdit: (editing: Editing) => void }) {
  const { food: repo } = useRepos();
  const { place, visits, rating, region } = item;
  const pins = useMemo(
    () => (place.lat !== null && place.lng !== null ? [{ id: place.id, name: place.name, text: rating === null ? "" : score(rating), lat: place.lat, lng: place.lng }] : []),
    [place, rating],
  );
  const undo = (message: string, remove: (id: string) => Promise<void>, restore: (id: string) => Promise<void>, id: string) =>
    remove(id).then(
      () => void toast(message, { action: { label: "되돌리기", onClick: () => void restore(id) } }),
      () => void toast.error("지우지 못했습니다. 다시 시도해 주세요."),
    );
  const spent = visits.reduce((sum, v) => sum + (v.amount ?? 0), 0);
  return (
    <>
      <PageHeader
        actions={
          <>
            <Button size="sm" onClick={() => onEdit(newVisit(item))}>
              <Plus /> 먹은 기록
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="가게 더 보기">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onEdit({ title: "가게 고치기", place })}>
                  <Pencil /> 가게 고치기
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => {
                    navigate("food");
                    void undo(`${place.name}을(를) 지웠습니다.`, repo.removePlace, repo.restorePlace, place.id);
                  }}
                >
                  <Trash2 /> 가게 지우기
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      >
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => navigate("food")}>
          <ChevronLeft /> 맛집
        </Button>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl animate-page px-4 pt-4 pb-16 @3xl/main:px-8">
          <h1 className="text-2xl font-semibold tracking-tight">{place.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {rating !== null && (
              <span className="text-foreground">
                <Stars rating={rating} />
              </span>
            )}
            {place.kind && <span>{place.kind}</span>}
            <span>{visits.length}번 먹음</span>
            {spent > 0 && <span className="tabular-nums">모두 {won(spent)}원</span>}
          </div>
          <div className="mt-6 grid gap-8 @3xl/main:grid-cols-[minmax(0,1fr)_18rem]">
            <section aria-label="위치" className="flex flex-col gap-3 @3xl/main:order-last">
              {pins.length > 0 && <FoodMap label={`${place.name} 지도`} pins={pins} className="h-44 rounded-lg border @3xl/main:h-56" />}
              {place.address && <p className="text-sm">{place.address}</p>}
              <div className="flex flex-wrap gap-2">
                {place.mapUrl ? (
                  <Button variant="outline" size="sm" onClick={() => void openExternal(place.mapUrl)}>
                    <ExternalLink /> {linkLabel(place.mapUrl)}에서 보기
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => void openExternal(naverSearch(place.name, region))}>
                    <Search /> 네이버 지도에서 찾기
                  </Button>
                )}
              </div>
            </section>
            <section aria-label="먹은 기록" className="min-w-0">
              {visits.length === 0 && <p className="text-sm text-muted-foreground">아직 먹은 기록이 없습니다.</p>}
              <ol className="divide-y">
                {visits.map((visit) => (
                  <VisitItem key={visit.id} visit={visit} onEdit={() => onEdit({ title: "먹은 기록 고치기", visit })} onRemove={() => void undo("기록을 지웠습니다.", repo.removeVisit, repo.restoreVisit, visit.id)} />
                ))}
              </ol>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

function VisitItem({ visit, onEdit, onRemove }: { visit: Visit; onEdit: () => void; onRemove: () => void }) {
  const { food: repo } = useRepos();
  const day = formatDay(visit.date, visit.date.slice(0, 4) !== today().slice(0, 4));
  return (
    <li className="py-5 first:pt-0">
      <div className="flex min-h-8 items-center gap-2 text-sm">
        <span className="font-medium tabular-nums">{day}</span>
        <Badge>{WAYS[visit.way]}</Badge>
        {visit.again !== null && <Badge color={visit.again ? "green" : "red"}>{againLabel(visit.way, visit.again)}</Badge>}
        <span className="flex-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`${day} 기록 더 보기`} className="text-muted-foreground">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> 고치기
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={onRemove}>
              <Trash2 /> 지우기
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {visit.rating !== null && <Stars rating={visit.rating} />}
        {visit.menu && <span>{visit.menu}</span>}
        {visit.amount !== null && <span className="text-muted-foreground tabular-nums">{won(visit.amount)}원</span>}
      </div>
      {visit.comment && <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{visit.comment}</p>}
      <ImageList images={visit.photos} onRemove={repo.removePhoto} onRestore={repo.restorePhoto} />
    </li>
  );
}
