import { ChevronLeft, ChevronRight, ImageOff, Trash2, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { useFileUrl } from "@/app/useFileUrl";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { swipe } from "@/lib/swipe";
import { cn } from "@/lib/utils";

interface Props<T> {
  images: T[];
  /** 보고 있는 이미지. 없으면 닫혀 있다. */
  openId: string | undefined;
  onOpen: (id: string | undefined) => void;
  onRemove: (image: T) => void;
}

const TOOL = "grid size-9 touch:size-11 shrink-0 place-items-center rounded-full text-white/80 outline-none hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/70 [&_svg]:size-5";

/** 이미지를 화면 가득 보여 준다. 사진 둘레는 밝기 설정과 상관없이 어둡다. 좌우 화살표나 옆으로 밀기로 넘긴다. */
export function ImageViewer<T extends { id: string; file: string }>({ images, openId, onOpen, onRemove }: Props<T>) {
  const at = images.findIndex((i) => i.id === openId);
  const image = images[at] as T | undefined;
  const many = images.length > 1;
  const step = (by: 1 | -1) => many && onOpen(images[(at + by + images.length) % images.length].id);
  return (
    <Dialog open={!!image} onOpenChange={(open) => !open && onOpen(undefined)}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
        className="inset-0 flex h-dvh max-h-none w-full max-w-none translate-0 flex-col gap-0 overflow-hidden rounded-none border-0 bg-black/95 p-0"
      >
        <div className="flex h-14 shrink-0 items-center gap-1 px-2 text-sm text-white/80 tabular-nums">
          <DialogTitle className="sr-only">사진 크게 보기</DialogTitle>
          <span className="px-2">{many && `${at + 1} / ${images.length}`}</span>
          <span className="flex-1" />
          <button type="button" aria-label="사진 지우기" title="사진 지우기" className={TOOL} onClick={() => image && onRemove(image)}>
            <Trash2 />
          </button>
          <button type="button" aria-label="닫기" title="닫기" className={TOOL} onClick={() => onOpen(undefined)}>
            <X />
          </button>
        </div>
        <div className="relative min-h-0 flex-1">
          {image && <Stage key={image.id} file={image.file} onStep={step} onClose={() => onOpen(undefined)} />}
          {many && (
            <>
              <button type="button" aria-label="이전 사진" className={cn(TOOL, "absolute top-1/2 left-2 -translate-y-1/2 bg-black/40")} onClick={() => step(-1)}>
                <ChevronLeft />
              </button>
              <button type="button" aria-label="다음 사진" className={cn(TOOL, "absolute top-1/2 right-2 -translate-y-1/2 bg-black/40")} onClick={() => step(1)}>
                <ChevronRight />
              </button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** 이미지 한 장. 누르면 누른 곳을 크게 보고, 다시 누르면 화면에 맞춘다. */
function Stage({ file, onStep, onClose }: { file: string; onStep: (by: 1 | -1) => void; onClose: () => void }) {
  const { url, failed } = useFileUrl(file);
  const box = useRef<HTMLDivElement>(null);
  const [canZoom, setCanZoom] = useState(false);
  /** 크게 볼 때의 폭과, 누른 곳의 이미지 안 위치(0~1) */
  const [zoom, setZoom] = useState<{ width: number; x: number; y: number }>();

  useLayoutEffect(() => {
    const el = box.current!;
    if (!zoom) return;
    el.scrollLeft = zoom.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = zoom.y * el.scrollHeight - el.clientHeight / 2;
  }, [zoom]);

  const toggle = (e: MouseEvent<HTMLImageElement>) => {
    if (zoom) return setZoom(undefined);
    const img = e.currentTarget;
    const shown = img.getBoundingClientRect();
    if (img.naturalWidth <= shown.width) return;
    // 원래 크기로 키우되, 폰에서 큰 사진이 지나치게 커지지 않게 한다. 긴 화면 캡처는 적어도 폭을 채운다.
    const width = Math.min(img.naturalWidth, Math.max(box.current!.clientWidth, shown.width * 3));
    setZoom({ width, x: (e.clientX - shown.left) / shown.width, y: (e.clientY - shown.top) / shown.height });
  };
  const measure = (img: HTMLImageElement) => setCanZoom(img.naturalWidth > img.clientWidth);

  return (
    <div
      ref={box}
      {...(!zoom && swipe(onStep))}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={cn("absolute inset-0 flex", zoom ? "overflow-auto overscroll-contain" : "overflow-hidden p-2 pt-0 md:px-14 md:pb-6")}
    >
      {url && (
        <img
          src={url}
          alt="크게 본 사진"
          draggable={false}
          onLoad={(e) => measure(e.currentTarget)}
          onClick={toggle}
          style={zoom && { width: zoom.width }}
          className={cn("m-auto animate-page", zoom ? "max-w-none shrink-0 cursor-zoom-out" : "max-h-full max-w-full object-contain", !zoom && canZoom && "cursor-zoom-in")}
        />
      )}
      {failed && (
        <p className="m-auto grid justify-items-center gap-2 text-sm text-white/80">
          <ImageOff /> 아직 받지 못한 사진입니다. 서버에 닿으면 저절로 나타납니다.
        </p>
      )}
    </div>
  );
}
