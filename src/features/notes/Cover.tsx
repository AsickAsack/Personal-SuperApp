import { useEffect, useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TAG_COLORS, TAG_LABEL, tagStyle, type TagColor } from "@/lib/tagColors";

/** cover 값: 'color:<태그 색>' 또는 'file:<저장된 파일 주소>' */
export function Cover({ cover }: { cover: string }) {
  const { files } = useRepos();
  const [url, setUrl] = useState<string>();
  const file = cover.startsWith("file:") ? cover.slice(5) : undefined;
  useEffect(() => {
    setUrl(undefined);
    if (file) void files.resolve(file).then(setUrl, () => undefined);
  }, [file, files]);
  if (!cover) return null;
  return file ? (
    <div className="h-48 w-full bg-muted">{url && <img src={url} alt="" className="size-full object-cover" />}</div>
  ) : (
    <div className="h-32 w-full" style={{ backgroundColor: tagStyle(cover.slice(6) as TagColor).backgroundColor }} />
  );
}

export function CoverPicker({ cover, onChange, children }: { cover: string; onChange: (cover: string) => void; children: ReactElement }) {
  const { files } = useRepos();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-64 space-y-3">
        <div className="grid grid-cols-3 gap-1.5">
          {TAG_COLORS.map((color) => (
            <PopoverClose asChild key={color}>
              <button type="button" onClick={() => onChange(`color:${color}`)} className="h-10 rounded-md text-xs outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring" style={tagStyle(color)}>
                {TAG_LABEL[color]}
              </button>
            </PopoverClose>
          ))}
        </div>
        <div className="flex gap-1.5">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => input.current?.click()}>
            이미지 고르기
          </Button>
          {cover && (
            <PopoverClose asChild>
              <Button variant="ghost" size="sm" onClick={() => onChange("")}>
                없애기
              </Button>
            </PopoverClose>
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
      </PopoverContent>
    </Popover>
  );
}
