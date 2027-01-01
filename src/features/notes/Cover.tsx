import { Lock } from "lucide-react";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TAG_COLORS, TAG_LABEL } from "@/lib/tagColors";
import { cn } from "@/lib/utils";
import { COVER_DESIGNS, coverStyle } from "./covers";

/** 표지 그림. 크기와 모양은 className으로 정한다. cover 값은 NoteSummary.cover 참고 */
export function CoverArt({ cover, className }: { cover: string; className?: string }) {
  const { files } = useRepos();
  const [url, setUrl] = useState<string>();
  const file = cover.startsWith("file:") ? cover.slice(5) : undefined;
  useEffect(() => {
    setUrl(undefined);
    let live = true;
    if (file) void files.resolve(file).then((next) => live && setUrl(next), () => undefined);
    return () => void (live = false);
  }, [file, files]);
  return (
    <div className={cn("overflow-hidden bg-muted", className)} style={file ? undefined : coverStyle(cover)}>
      {url && <img src={url} alt="" draggable={false} className="size-full object-cover" />}
    </div>
  );
}

/** 페이지 맨 위의 가로 커버 */
export function Cover({ cover }: { cover: string }) {
  return cover ? <CoverArt cover={cover} className={cn("w-full", cover.startsWith("file:") ? "h-48" : "h-32")} /> : null;
}

/** 그룹 표지. 책처럼 왼쪽에 책등이 있다. */
export function BookCover({ cover, icon, locked, className }: { cover: string; icon?: string; locked?: boolean; className?: string }) {
  return (
    <div className={cn("relative aspect-3/4 shrink-0 overflow-hidden rounded-l-sm rounded-r-lg border border-foreground/10 shadow-sm", className)}>
      <CoverArt cover={cover} className="size-full" />
      <span aria-hidden className="absolute inset-y-0 left-0 w-[9%] border-r border-black/10 bg-linear-to-r from-black/15 to-black/5" />
      {(locked || icon) && (
        <span aria-hidden className="absolute inset-0 grid place-items-center pl-[9%]">
          <span className="grid size-12 place-items-center rounded-full bg-background/85 text-2xl leading-none text-foreground shadow-sm">{locked ? <Lock className="size-5" /> : icon}</span>
        </span>
      )}
    </div>
  );
}

/** 기본 표지와 색, 사진 고르기 */
export function CoverOptions({ cover, onChange, clearable }: { cover: string; onChange: (cover: string) => void; clearable?: boolean }) {
  const { files } = useRepos();
  const input = useRef<HTMLInputElement>(null);
  const swatch = (value: string, label: string) => (
    <button key={value} type="button" title={label} aria-label={label} aria-pressed={cover === value} onClick={() => onChange(value)} className="rounded-md ring-offset-2 ring-offset-popover outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-primary">
      <CoverArt cover={value} className="h-10 rounded-md border border-foreground/10" />
    </button>
  );
  return (
    <div className="space-y-3">
      <div role="group" aria-label="무늬" className="grid grid-cols-5 gap-2">{COVER_DESIGNS.map((d) => swatch(`design:${d.id}`, d.label))}</div>
      <div role="group" aria-label="색" className="grid grid-cols-5 gap-2">{TAG_COLORS.map((c) => swatch(`color:${c}`, TAG_LABEL[c]))}</div>
      <div className="flex gap-1.5">
        <Button type="button" variant="outline" size="sm" className="flex-1" onClick={() => input.current?.click()}>
          내 사진 고르기
        </Button>
        {clearable && cover && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
            없애기
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) files.add(file).then((url) => onChange(`file:${url}`), (error: Error) => toast.error(error.message));
        }}
      />
    </div>
  );
}

export function CoverPicker({ cover, onChange, clearable = true, children }: { cover: string; onChange: (cover: string) => void; clearable?: boolean; children: ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-72">
        <CoverOptions
          cover={cover}
          clearable={clearable}
          onChange={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
