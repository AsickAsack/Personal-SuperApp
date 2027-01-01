import { lazy, Suspense, type ComponentProps } from "react";
import { Utensils } from "lucide-react";
import { useFileUrl } from "@/app/useFileUrl";
import { cn } from "@/lib/utils";
import type { PlaceMap } from "./PlaceMap";

const LazyMap = lazy(() => import("./PlaceMap").then((m) => ({ default: m.PlaceMap })));
/** 지도 라이브러리는 커서, 지도를 처음 볼 때 읽는다. */
export const FoodMap = (props: ComponentProps<typeof PlaceMap>) => (
  <Suspense fallback={<div className={cn("bg-muted", props.className)} />}>
    <LazyMap {...props} />
  </Suspense>
);

/** 가게의 대표 사진. 없거나 아직 받지 못했으면 아이콘으로 자리를 채운다. */
export function Cover({ file, className }: { file: string | undefined; className?: string }) {
  const { url } = useFileUrl(file);
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground/50", className)}>
      {url ? <img src={url} alt="" draggable={false} className="size-full object-cover" /> : <Utensils className="size-6" />}
    </span>
  );
}

/** 여러 개 가운데 하나를 고르는 둥근 단추. 다시 누르면 고르지 않은 것이 된다. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T | null; onChange: (value: T | null) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(value === o.value ? null : o.value)}
          className="h-8 rounded-full border px-3 text-sm whitespace-nowrap text-muted-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-foreground touch:h-9"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
