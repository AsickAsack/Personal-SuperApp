import type { RefObject } from "react";
import type { Work } from "@/data/reviews";
import { formatShortDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { CardList } from "../CardList";
import { Cover } from "../parts";
import { openSection, SECTIONS } from "../sections";
import { CardStars } from "../Stars";
import { WORK_KINDS } from "./kinds";

const about = (w: Work) => [w.creator, w.source, w.category].filter(Boolean).join(" · ");
/** 좁은 칸이라 기간 대신 끝낸 날 하나만 보인다. */
const when = (w: Work) => [w.status !== "done" && WORK_KINDS[w.kind].statuses[w.status], w.endedOn ? formatShortDay(w.endedOn) : w.startedOn && `${formatShortDay(w.startedOn)}부터`].filter(Boolean).join(" · ");

/** 그림이 없으면 세로 카드는 제목을 적은 표지로, 나머지는 아이콘으로 자리를 채운다. */
export function WorkCover({ work, titled, className }: { work: Work; titled?: boolean; className?: string }) {
  const Icon = SECTIONS.find((s) => s.id === work.kind)!.icon;
  return <Cover file={work.cover?.file ?? work.photos[0]?.file} at={work.cover ?? undefined} fallback={titled ? <span className="line-clamp-5 px-4 text-center text-base font-medium break-keep text-muted-foreground">{work.title}</span> : <Icon />} className={className} />;
}

function WorkRow({ work }: { work: Work }) {
  const { portrait } = WORK_KINDS[work.kind];
  return (
    <button type="button" onClick={() => openSection(work.kind, work.id)} className="flex w-full items-center gap-3.5 rounded-lg p-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
      <WorkCover work={work} className={cn("rounded-md", portrait ? "aspect-2/3 w-16" : "aspect-video w-36")} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-base leading-snug font-semibold break-keep">{work.title}</span>
        <CardStars rating={work.rating} />
        <span className="block truncate text-xs leading-5 text-muted-foreground">{about(work)}</span>
        <span className="block truncate text-xs text-muted-foreground">{when(work)}</span>
      </span>
    </button>
  );
}

function WorkCard({ work }: { work: Work }) {
  const { portrait } = WORK_KINDS[work.kind];
  return (
    <button type="button" onClick={() => openSection(work.kind, work.id)} className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card text-left text-sm outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring">
      <WorkCover work={work} titled={portrait} className={cn("w-full", portrait ? "aspect-2/3" : "aspect-video")} />
      <span className="block w-full p-3">
        <span className="block truncate text-base font-semibold">{work.title}</span>
        <CardStars rating={work.rating} />
        <span className="mt-1 block h-4 truncate text-xs text-muted-foreground">{about(work)}</span>
        <span className="mt-0.5 block h-4 truncate text-xs text-muted-foreground">{when(work)}</span>
      </span>
    </button>
  );
}

export function WorkList({ items, portrait, scroll }: { items: Work[]; portrait: boolean; scroll: RefObject<number> }) {
  return <CardList items={items} id={(w) => w.id} scroll={scroll} card={portrait ? { width: 168, ratio: 1.5, text: 110 } : { width: 260, ratio: 9 / 16, text: 110 }} row={portrait ? 112 : 104} renderRow={(w) => <WorkRow work={w} />} renderCard={(w) => <WorkCard work={w} />} />;
}
