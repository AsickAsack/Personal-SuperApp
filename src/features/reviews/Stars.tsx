import { Star } from "lucide-react";
import type { KeyboardEvent, PointerEvent } from "react";
import { cn } from "@/lib/utils";
import { score } from "./score";

/** 별 다섯 개. rating은 반 개 단위(0~10) */
function Row({ rating, size }: { rating: number; size: string }) {
  return (
    <span aria-hidden className="relative inline-flex shrink-0">
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} className={cn(size, "shrink-0 fill-muted-foreground/20 stroke-none")} />
      ))}
      <span className="absolute inset-y-0 left-0 flex overflow-hidden" style={{ width: `${rating * 10}%` }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Star key={i} className={cn(size, "shrink-0 fill-(--star) stroke-none")} />
        ))}
      </span>
    </span>
  );
}

const SIZES = {
  sm: { text: "gap-1.5 text-sm font-medium", star: "size-4" },
  /** 목록의 카드 */
  md: { text: "gap-1.5 text-base font-bold", star: "size-4.5" },
  /** 기록 맨 위 */
  lg: { text: "gap-2.5 text-3xl font-bold tracking-tight", star: "size-7" },
};
export function Stars({ rating, size = "sm" }: { rating: number; size?: keyof typeof SIZES }) {
  return (
    <span role="img" aria-label={`별점 ${score(rating)}`} className={cn("inline-flex items-center tabular-nums", SIZES[size].text)}>
      <Row rating={rating} size={SIZES[size].star} />
      {score(rating)}
    </span>
  );
}

/** 목록에서 제목 아래에 두는 별점. 매기지 않았어도 자리를 지켜 줄이 맞는다. */
export const CardStars = ({ rating }: { rating: number | null }) => (
  <span className="flex h-6 items-center">{rating === null ? <span className="text-xs text-muted-foreground">별점 없음</span> : <Stars rating={rating} size="md" />}</span>
);

/** 좁은 곳에 쓰는 별 하나와 숫자 */
export function Score({ rating, className }: { rating: number; className?: string }) {
  return (
    <span role="img" aria-label={`별점 ${score(rating)}`} className={cn("inline-flex shrink-0 items-center gap-0.5 text-sm font-medium tabular-nums", className)}>
      <Star className="size-3.5 fill-(--star) stroke-none" />
      {score(rating)}
    </span>
  );
}

/** 누르거나 옆으로 밀어 반 개 단위로 매긴다. 화살표 키로도 된다. */
export function StarsInput({ value, onChange }: { value: number | null; onChange: (rating: number | null) => void }) {
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onChange(Math.min(10, Math.max(1, Math.ceil(((e.clientX - r.left) / r.width) * 10))));
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (value ?? 0) + step;
    onChange(next < 1 ? null : Math.min(10, next));
  };
  return (
    <div className="flex h-9 items-center gap-3">
      <div
        role="slider"
        tabIndex={0}
        aria-label="별점"
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={(value ?? 0) / 2}
        aria-valuetext={value ? `${score(value)}점` : "매기지 않음"}
        onKeyDown={key}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && at(e)}
        className="inline-flex cursor-pointer touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Row rating={value ?? 0} size="size-8 touch:size-9" />
      </div>
      <span className="text-sm font-medium tabular-nums">{value ? score(value) : <span className="font-normal text-muted-foreground">별을 눌러 매기세요</span>}</span>
      {value && (
        <button type="button" className="text-xs text-muted-foreground underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring touch:p-2" onClick={() => onChange(null)}>
          지우기
        </button>
      )}
    </div>
  );
}
