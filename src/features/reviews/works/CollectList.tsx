import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef } from "react";
import type { TextField, Work } from "@/data/reviews";
import { cn } from "@/lib/utils";
import { chip } from "../parts";
import { openSection } from "../sections";
import { CardStars } from "../Stars";
import { WORK_KINDS } from "./kinds";
import { WorkCover } from "./WorkList";

/** 재밌었던 점이나 기억에 남는 문장처럼 한 칸만 모아 본다. */
export function CollectList({ items, field, fields, onField }: { items: Work[]; field: TextField; fields: TextField[]; onField: (field: TextField) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const filled = items.filter((w) => w[field]);
  const label = (f: TextField) => (items[0] ? WORK_KINDS[items[0].kind].texts.find((t) => t.field === f)!.label : "");
  const rows = useVirtualizer({ count: filled.length, getScrollElement: () => box.current, estimateSize: () => 140, getItemKey: (i) => filled[i].id, overscan: 5 });
  return (
    <div ref={box} className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 @3xl/main:px-8">
        {fields.length > 1 && (
          <div role="group" aria-label="모아 볼 칸" className="flex flex-wrap gap-1.5 pb-2">
            {fields.map((f) => (
              <button key={f} type="button" aria-pressed={f === field} onClick={() => onField(f)} className={chip}>
                {label(f)}
              </button>
            ))}
          </div>
        )}
        {filled.length === 0 && <p className="pt-10 text-center text-sm text-muted-foreground">"{label(field)}" 칸을 적은 기록이 없습니다.</p>}
        <ul aria-label={label(field)} className="relative max-w-3xl" style={{ height: rows.getTotalSize() }}>
          {rows.getVirtualItems().map((row) => {
            const work = filled[row.index];
            return (
              <li key={row.key} data-index={row.index} ref={rows.measureElement} className="absolute inset-x-0 top-0 border-b py-4" style={{ transform: `translateY(${row.start}px)` }}>
                <button type="button" onClick={() => openSection(work.kind, work.id)} className="group flex max-w-full items-center gap-3 rounded text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <WorkCover work={work} className={cn("rounded", WORK_KINDS[work.kind].portrait ? "aspect-2/3 w-8" : "aspect-video w-18")} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold group-hover:underline">{work.title}</span>
                    <CardStars rating={work.rating} />
                  </span>
                </button>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{work[field]}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
