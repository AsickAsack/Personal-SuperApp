import { useVirtualizer } from "@tanstack/react-virtual";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { navigate } from "@/app/router";
import { formatShortDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { WAYS, type PlaceSummary } from "./model";
import { Cover } from "./parts";
import { Score } from "./Stars";

const ROW = 88;
const GAP = 16;

const openPlace = (p: PlaceSummary) => navigate("food", "place", p.place.id);
const about = (p: PlaceSummary) => [p.place.kind, p.region].filter(Boolean).join(" · ");
const history = (p: PlaceSummary) => (p.lastDate ? [formatShortDay(p.lastDate), WAYS[p.visits[0].way], p.visits.length > 1 && `${p.visits.length}번 먹음`].filter(Boolean).join(" · ") : "아직 기록 없음");

/** 사진이 왼쪽에 있는 한 줄. 폰의 목록과 지도에서 고른 가게에 쓴다. */
export function PlaceRow({ item, className }: { item: PlaceSummary; className?: string }) {
  const menu = item.visits[0]?.menu;
  return (
    <button type="button" onClick={() => openPlace(item)} className={cn("flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <Cover file={item.cover?.file} className="size-18 rounded-md" />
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
      <Cover file={item.cover?.file} className="aspect-4/3 w-full" />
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

/** 보이는 줄만 그린다. 좁으면 한 줄에 하나, 넓으면 사진 카드 여러 장 */
export function PlaceList({ items, scroll }: { items: PlaceSummary[]; scroll: RefObject<number> }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!.firstElementChild!;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const columns = width < 480 ? 1 : Math.max(2, Math.floor((width + GAP) / (220 + GAP)));
  const cards = columns > 1;
  const card = (width - GAP * (columns - 1)) / columns;
  // 그리기 전에 쓰는 어림. 사진(4:3)과 글 세 줄이고, 그린 뒤에는 실제 높이를 잰다.
  const height = cards ? Math.round((card - 2) * 0.75) + 91 + GAP : ROW;
  const rows = useVirtualizer({
    count: width ? Math.ceil(items.length / columns) : 0,
    getScrollElement: () => box.current,
    estimateSize: () => height,
    initialOffset: () => scroll.current,
    overscan: 3,
  });
  useLayoutEffect(() => rows.measure(), [rows, height]);
  return (
    <div ref={box} className="min-h-0 flex-1 overflow-y-auto" onScroll={(e) => void (scroll.current = e.currentTarget.scrollTop)}>
      <div className="mx-auto w-full max-w-6xl px-2 @lg/main:px-4 @3xl/main:px-8">
        <ul className="relative mb-16" style={{ height: rows.getTotalSize() }}>
          {rows.getVirtualItems().map((row) => (
            <li key={row.key} data-index={row.index} ref={rows.measureElement} className={cn("absolute inset-x-0 top-0", cards && "grid pb-4")} style={{ transform: `translateY(${row.start}px)`, ...(cards && { gap: GAP, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }) }}>
              {items.slice(row.index * columns, (row.index + 1) * columns).map((item) => (cards ? <PlaceCard key={item.place.id} item={item} /> : <PlaceRow key={item.place.id} item={item} />))}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
