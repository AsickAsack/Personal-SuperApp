import type { RefObject } from "react";
import type { Work } from "@/data/reviews";
import { formatShortDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { CardList } from "../CardList";
import { Cover } from "../parts";
import { openSection, SECTIONS } from "../sections";
import { Score } from "../Stars";
import { WORK_KINDS } from "./kinds";

const about = (w: Work) => [w.creator, w.source, w.category].filter(Boolean).join(" · ");
/** 좁은 칸이라 기간 대신 끝낸 날 하나만 보인다. */
const when = (w: Work) => [w.status !== "done" && WORK_KINDS[w.kind].statuses[w.status], w.endedOn ? formatShortDay(w.endedOn) : w.startedOn && `${formatShortDay(w.startedOn)}부터`].filter(Boolean).join(" · ");

/** 그림이 없으면 세로 카드는 제목을 적은 표지로, 나머지는 아이콘으로 자리를 채운다. */
export function WorkCover({ work, titled, className }: { work: Work; titled?: boolean; className?: string }) {
  const Icon = SECTIONS.find((s) => s.id === work.kind)!.icon;
  return <Cover file={work.photos[0]?.file} fallback={titled ? <span className="line-clamp-5 px-4 text-center text-base font-medium break-keep text-muted-foreground">{work.title}</span> : <Icon />} className={className} />;
}

function WorkRow({ work }: { work: Work }) {
  return (
    <button type="button" onClick={() => openSection(work.kind, work.id)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
      <WorkCover work={work} className={cn("h-18 rounded-md", WORK_KINDS[work.kind].portrait ? "w-12" : "w-18")} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{work.title}</span>
          {work.rating !== null && <Score rating={work.rating} />}
        </span>
        <span className="block truncate text-muted-foreground">{about(work)}</span>
        <span className="block truncate text-xs text-muted-foreground">{when(work)}</span>
      </span>
    </button>
  );
}

function WorkCard({ work }: { work: Work }) {
  const { portrait } = WORK_KINDS[work.kind];
  return (
    <button type="button" onClick={() => openSection(work.kind, work.id)} className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card text-left text-sm outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring">
      <WorkCover work={work} titled={portrait} className={cn("w-full", portrait ? "aspect-3/4" : "aspect-4/3")} />
      <span className="block w-full p-3">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-medium">{work.title}</span>
          {work.rating !== null && <Score rating={work.rating} />}
        </span>
        <span className="block h-5 truncate text-muted-foreground">{about(work)}</span>
        <span className="mt-1 block h-4 truncate text-xs text-muted-foreground">{when(work)}</span>
      </span>
    </button>
  );
}

export function WorkList({ items, portrait, scroll }: { items: Work[]; portrait: boolean; scroll: RefObject<number> }) {
  return <CardList items={items} id={(w) => w.id} scroll={scroll} card={portrait ? { width: 168, ratio: 4 / 3, text: 91 } : { width: 220, ratio: 0.75, text: 91 }} row={88} renderRow={(w) => <WorkRow work={w} />} renderCard={(w) => <WorkCard work={w} />} />;
}
