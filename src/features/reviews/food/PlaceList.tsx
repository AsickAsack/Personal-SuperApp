import type { RefObject } from "react";
import { formatShortDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { CardList } from "../CardList";
import { openSection } from "../sections";
import { Score } from "../Stars";
import { WAYS, type PlaceSummary } from "./model";
import { PlaceCover } from "./parts";

const openPlace = (p: PlaceSummary) => openSection("food", "place", p.place.id);
const about = (p: PlaceSummary) => [p.place.kind, p.region].filter(Boolean).join(" · ");
const history = (p: PlaceSummary) => (p.lastDate ? [formatShortDay(p.lastDate), WAYS[p.visits[0].way], p.visits.length > 1 && `${p.visits.length}번 먹음`].filter(Boolean).join(" · ") : "아직 기록 없음");

/** 사진이 왼쪽에 있는 한 줄. 폰의 목록과 지도에서 고른 가게에 쓴다. */
export function PlaceRow({ item, className }: { item: PlaceSummary; className?: string }) {
  const menu = item.visits[0]?.menu;
  return (
    <button type="button" onClick={() => openPlace(item)} className={cn("flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <PlaceCover file={item.cover?.file} className="size-18 rounded-md" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{item.place.name}</span>
          {item.rating !== null && <Score rating={item.rating} />}
        </span>
        <span className="block truncate text-muted-foreground">{menu || about(item)}</span>
        <span className="block truncate text-xs text-muted-foreground">{[menu && about(item), history(item)].filter(Boolean).join(" · ")}</span>
      </span>
    </button>
  );
}

function PlaceCard({ item }: { item: PlaceSummary }) {
  return (
    <button type="button" onClick={() => openPlace(item)} className="group flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card text-left text-sm outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring">
      <PlaceCover file={item.cover?.file} className="aspect-4/3 w-full" />
      <span className="block w-full p-3">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-medium">{item.place.name}</span>
          {item.rating !== null && <Score rating={item.rating} />}
        </span>
        <span className="block h-5 truncate text-muted-foreground">{about(item)}</span>
        <span className="mt-1 block truncate text-xs text-muted-foreground">{history(item)}</span>
      </span>
    </button>
  );
}

export const PlaceList = ({ items, scroll }: { items: PlaceSummary[]; scroll: RefObject<number> }) => (
  <CardList items={items} id={(p) => p.place.id} scroll={scroll} card={{ width: 220, ratio: 0.75, text: 91 }} row={88} renderRow={(p) => <PlaceRow item={p} />} renderCard={(p) => <PlaceCard item={p} />} />
);
