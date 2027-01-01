import { LoaderCircle, Scan, X } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { toast } from "sonner";
import { useFileUrl } from "@/app/useFileUrl";
import { Field } from "@/components/form";
import { PickImages, useDraftImages, useImageDrop, type DraftImage } from "@/components/images";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CoverImage } from "@/data/reviews";
import { fetchWebImage } from "@/data/webImage";
import { TOUCH } from "@/lib/screen";
import { cn } from "@/lib/utils";
import { FramedImage } from "../parts";

const MAX_ZOOM = 3;
/** 자리와 그림의 비율이 이만큼 다르면(정사각형 앱 아이콘 등) 잘라 채우지 않고 전체를 보이는 것으로 시작한다. */
const MISMATCH = 1.5;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const sizeOf = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return { width: image.naturalWidth, height: image.naturalHeight };
};

/** 저장하기 전까지 들고 있는 썸네일. 링크는 받아서 파일로 다룬다. */
export function useCoverDraft(ratio: number, onChange: (cover: CoverImage | null) => void) {
  const draft = useDraftImages();
  const [link, setLink] = useState("");
  const [loading, setLoading] = useState(false);
  const take = async (files: File[]) => {
    const [image] = await draft.add(files.slice(0, 1));
    if (!image) return undefined;
    const { width, height } = await sizeOf(image.url);
    const shape = width / height / ratio;
    const cover: CoverImage = { file: "", x: 0.5, y: 0.5, zoom: Math.max(shape, 1 / shape) > MISMATCH ? 0 : 1 };
    onChange(cover);
    return { image, cover };
  };
  return {
    picked: draft.images.at(-1) as DraftImage | undefined,
    link,
    setLink,
    loading,
    take,
    /** 적어 둔 링크의 이미지를 받는다. 받지 못했으면 알리고 undefined */
    async takeLink() {
      setLoading(true);
      try {
        const url = link.trim();
        if (!/^https?:\/\/\S+$/i.test(url)) throw new Error("링크는 https://로 시작해야 합니다.");
        const taken = await take([await fetchWebImage(url)]);
        if (taken) setLink("");
        return taken;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "이미지를 받지 못했습니다.");
        return undefined;
      } finally {
        setLoading(false);
      }
    },
    clear() {
      draft.clear(draft.images);
      onChange(null);
    },
  };
}

export function CoverField({ portrait, cover, draft, onChange }: { portrait: boolean; cover: CoverImage | null; draft: ReturnType<typeof useCoverDraft>; onChange: (cover: CoverImage) => void }) {
  const saved = useFileUrl(draft.picked ? undefined : cover?.file || undefined);
  const url = draft.picked?.url ?? saved.url;
  const drop = useImageDrop((files) => void draft.take(files));
  const ready = !!cover && !!url;
  return (
    <Field label="썸네일" htmlFor="work-cover-link">
      <div className={cn("flex gap-4", !portrait && "max-sm:flex-col")} {...drop.handlers}>
        <div className={cn("shrink-0", portrait ? "w-28 sm:w-36" : "w-full sm:w-72")}>
          {ready ? (
            <Frame cover={cover} url={url} portrait={portrait} onChange={onChange} />
          ) : (
            <div className={cn("grid place-items-center rounded-md border border-dashed px-3 text-center text-xs text-muted-foreground", portrait ? "aspect-2/3" : "aspect-video", drop.over && "border-primary bg-primary/5")}>목록에 크게 보일 그림</div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-2.5">
          {ready && (
            <>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  aria-label="썸네일 크기"
                  min={1}
                  max={MAX_ZOOM}
                  step={0.05}
                  value={cover.zoom || 1}
                  onChange={(e) => onChange({ ...cover, zoom: Number(e.target.value) })}
                  className="h-8 min-w-0 flex-1 accent-primary"
                />
                <Button type="button" size="sm" variant={cover.zoom ? "outline" : "secondary"} aria-pressed={!cover.zoom} onClick={() => onChange({ ...cover, zoom: cover.zoom ? 0 : 1 })}>
                  <Scan /> 전체 보이기
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{cover.zoom ? "그림을 끌어 위치를 맞추세요." : "그림 전체가 보입니다. 크기를 움직이면 자리를 채웁니다."}</p>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Input
              id="work-cover-link"
              className="min-w-36 flex-1"
              inputMode="url"
              autoComplete="off"
              placeholder="이미지나 상점 페이지 링크"
              value={draft.link}
              onChange={(e) => draft.setLink(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (draft.link.trim() && !draft.loading) void draft.takeLink();
              }}
            />
            <Button type="button" variant="outline" className="touch:h-10" disabled={!draft.link.trim() || draft.loading} onClick={() => void draft.takeLink()}>
              {draft.loading && <LoaderCircle className="animate-spin" />} 가져오기
            </Button>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <PickImages label="썸네일 올리기" text="이미지 올리기" onPick={(files) => void draft.take(files)} />
            <span className="flex-1">{!TOUCH && "붙여 넣어도 됩니다."}</span>
            {cover && (
              <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={draft.clear}>
                <X /> 지우기
              </Button>
            )}
          </div>
        </div>
      </div>
    </Field>
  );
}

/** 목록과 같은 비율의 자리. 그림을 끌거나 화살표 키로 보이는 곳을 옮긴다. */
function Frame({ cover, url, portrait, onChange }: { cover: CoverImage; url: string; portrait: boolean; onChange: (cover: CoverImage) => void }) {
  const from = useRef<{ x: number; y: number; cover: CoverImage; spareX: number; spareY: number }>(undefined);
  const start = (e: PointerEvent<HTMLDivElement>) => {
    const image = e.currentTarget.querySelector("img");
    if (!cover.zoom || !image?.naturalWidth) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { clientWidth: w, clientHeight: h } = e.currentTarget;
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * cover.zoom;
    from.current = { x: e.clientX, y: e.clientY, cover, spareX: image.naturalWidth * scale - w, spareY: image.naturalHeight * scale - h };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = from.current;
    if (!f || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const shift = (at: number, moved: number, spare: number) => (spare > 1 ? clamp(at - moved / spare, 0, 1) : at);
    onChange({ ...cover, x: shift(f.cover.x, e.clientX - f.x, f.spareX), y: shift(f.cover.y, e.clientY - f.y, f.spareY) });
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[e.key];
    if (!step || !cover.zoom) return;
    e.preventDefault();
    onChange({ ...cover, x: clamp(cover.x + step[0], 0, 1), y: clamp(cover.y + step[1], 0, 1) });
  };
  return (
    <div
      role="group"
      tabIndex={0}
      aria-label="썸네일 위치"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={() => void (from.current = undefined)}
      onKeyDown={key}
      className={cn("relative touch-none overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring", portrait ? "aspect-2/3" : "aspect-video", cover.zoom && "cursor-move")}
    >
      <FramedImage url={url} at={cover} />
    </div>
  );
}
