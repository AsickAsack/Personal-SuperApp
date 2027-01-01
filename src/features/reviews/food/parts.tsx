import { Utensils } from "lucide-react";
import { lazy, Suspense, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Cover } from "../parts";
import type { PlaceMap } from "./PlaceMap";

const LazyMap = lazy(() => import("./PlaceMap").then((m) => ({ default: m.PlaceMap })));
/** 지도 라이브러리는 커서, 지도를 처음 볼 때 읽는다. */
export const FoodMap = (props: ComponentProps<typeof PlaceMap>) => (
  <Suspense fallback={<div className={cn("bg-muted", props.className)} />}>
    <LazyMap {...props} />
  </Suspense>
);

/** 가게의 대표 사진 */
export const PlaceCover = (props: { file: string | undefined; className?: string }) => <Cover fallback={<Utensils />} {...props} />;
