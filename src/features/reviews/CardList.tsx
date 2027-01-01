import { useVirtualizer } from "@tanstack/react-virtual";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";

const GAP = 16;

interface Props<T> {
  items: T[];
  id: (item: T) => string;
  /** 목록을 떠났다 돌아와도 보던 자리를 지킨다. */
  scroll: RefObject<number>;
  /** 카드의 가장 좁은 폭과, 사진의 높이 ÷ 폭, 사진 아래 글의 높이 */
  card: { width: number; ratio: number; text: number };
  /** 한 줄의 높이 */
  row: number;
  renderRow: (item: T) => ReactNode;
  renderCard: (item: T) => ReactNode;
}

/** 보이는 줄만 그린다. 좁으면 한 줄에 하나(renderRow), 넓으면 사진 카드 여러 장(renderCard) */
export function CardList<T>({ items, id, scroll, card, row, renderRow, renderCard }: Props<T>) {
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
  const columns = width < 480 ? 1 : Math.max(2, Math.floor((width + GAP) / (card.width + GAP)));
  const cards = columns > 1;
  const cardWidth = (width - GAP * (columns - 1)) / columns;
  // 그리기 전에 쓰는 어림이고, 그린 뒤에는 실제 높이를 잰다.
  const height = cards ? Math.round((cardWidth - 2) * card.ratio) + card.text + GAP : row;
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
          {rows.getVirtualItems().map((line) => (
            <li key={line.key} data-index={line.index} ref={rows.measureElement} className={cn("absolute inset-x-0 top-0", cards && "grid pb-4")} style={{ transform: `translateY(${line.start}px)`, ...(cards && { gap: GAP, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }) }}>
              {items.slice(line.index * columns, (line.index + 1) * columns).map((item) => (
                <Fragment key={id(item)}>{cards ? renderCard(item) : renderRow(item)}</Fragment>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
