import { loadFrimousseData, type FrimousseEmoji } from "@blocknote/core/emoji-data";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { hangulIncludes } from "@/lib/hangul";

const COLUMNS = 9;
type Row = { heading: string } | { emojis: FrimousseEmoji[] };

/** 이모지 고르기. 데이터는 앱에 들어 있어 오프라인에서도 된다. */
export function EmojiPicker({ children, onPick, onClear }: { children: ReactElement; onPick: (emoji: string) => void; onClear?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-[21rem] p-0" contentEditable={false}>
        <EmojiGrid
          onPick={(e) => {
            onPick(e);
            setOpen(false);
          }}
          onClear={
            onClear &&
            (() => {
              onClear();
              setOpen(false);
            })
          }
        />
      </PopoverContent>
    </Popover>
  );
}

function EmojiGrid({ onPick, onClear }: { onPick: (emoji: string) => void; onClear?: () => void }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadFrimousseData>>>();
  const [query, setQuery] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => void loadFrimousseData("ko").then(setData), []);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const add = (emojis: FrimousseEmoji[]) => {
      for (let i = 0; i < emojis.length; i += COLUMNS) out.push({ emojis: emojis.slice(i, i + COLUMNS) });
    };
    if (!data) return out;
    if (query.trim()) add(data.emojis.filter((e) => [e.label, ...e.tags].some((t) => hangulIncludes(t, query))));
    else
      for (const { index, label } of data.categories) {
        out.push({ heading: label });
        add(data.emojis.filter((e) => e.category === index));
      }
    return out;
  }, [data, query]);

  const virtual = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, estimateSize: () => 36, overscan: 4 });

  return (
    <>
      <div className="flex gap-1.5 border-b p-2">
        <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이모지 찾기" aria-label="이모지 찾기" />
        {onClear && (
          <Button variant="ghost" size="sm" className="font-normal text-muted-foreground" onClick={onClear}>
            없애기
          </Button>
        )}
      </div>
      <div ref={scroller} className="h-64 overflow-y-auto px-2">
        {data && rows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">맞는 이모지가 없습니다.</p>}
        <div className="relative" style={{ height: virtual.getTotalSize() }}>
          {virtual.getVirtualItems().map(({ index, start, key }) => {
            const row = rows[index];
            return (
              <div key={key} className="absolute inset-x-0 top-0 flex h-9 items-center" style={{ transform: `translateY(${start}px)` }}>
                {"heading" in row ? (
                  <span className="px-1 pt-2 text-xs font-medium text-muted-foreground">{row.heading}</span>
                ) : (
                  row.emojis.map((e) => (
                    <button key={e.emoji} type="button" title={e.label} aria-label={e.label} onClick={() => onPick(e.emoji)} className="grid size-9 place-items-center rounded-md text-xl outline-none hover:bg-accent focus-visible:bg-accent">
                      {e.emoji}
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
