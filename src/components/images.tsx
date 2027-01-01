import { FileImage, ImageOff, ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { useFileUrl } from "@/app/useFileUrl";
import { ImageViewer } from "./ImageViewer";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const TILE = "overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";
const GRID = "mt-2 grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2";

/** 이 기기의 화면이 그릴 수 있는 이미지인지. 아이폰의 HEIC처럼 못 그리는 것을 넣어 빈 칸이 남지 않게 한다. */
async function drawable(file: File) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

/** 이미지만 골라낸다. 넣을 수 없는 것이 섞여 있으면 알린다. */
async function usable(files: File[]) {
  const ok = await Promise.all(files.map((f) => f.type.startsWith("image/") && drawable(f)));
  const bad = files.filter((_, i) => !ok[i]);
  if (bad.length) toast.error(`${bad[0].name}${bad.length > 1 ? ` 외 ${bad.length - 1}개` : ""}: 보여 줄 수 없는 파일입니다. JPG나 PNG 이미지를 넣어 주세요.`);
  return files.filter((_, i) => ok[i]);
}

/** 용량을 줄이지 않고 넣기로 고른 파일 */
const originals = new WeakSet<File>();

export interface StoredImage {
  id: string;
  /** FilesRepository의 주소 */
  file: string;
}

/** 이미지를 저장소에 넣고 그 주소들로 save를 부른다. 모두 저장했으면 true */
export function useSaveImages() {
  const { files: repo } = useRepos();
  return async (files: File[], save: (saved: string[]) => Promise<void>) => {
    try {
      const images = await usable(files);
      if (!images.length) return false;
      const saved: string[] = [];
      for (const image of images) saved.push(await repo.add(image, { original: originals.has(image) }));
      await save(saved);
      return true;
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "사진을 저장하지 못했습니다.");
      return false;
    }
  };
}

/**
 * 이미지를 붙여 넣거나 끌어다 놓는 칸. 요소에 {...handlers}로 단다.
 * 겹쳐 있으면 안쪽 칸이 받는다. 글이 함께 복사된 것(엑셀, 워드)은 평소처럼 글로 붙는다.
 */
export function useImageDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const handlers = {
    onDragOver(e: DragEvent) {
      const mine = !e.defaultPrevented && e.dataTransfer.types.includes("Files");
      setOver(mine);
      if (!mine) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    },
    onDragLeave(e: DragEvent) {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
    onDrop(e: DragEvent) {
      setOver(false);
      if (e.defaultPrevented || !e.dataTransfer.files.length) return;
      e.preventDefault();
      onFiles([...e.dataTransfer.files]);
    },
    onPaste(e: ClipboardEvent) {
      const images = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
      if (e.defaultPrevented || !images.length || e.clipboardData.getData("text/plain")) return;
      e.preventDefault();
      onFiles(images);
    },
  };
  return { over, handlers };
}

/** text를 주면 아이콘 대신 글자가 있는 단추가 된다. */
export function PickImages({ label, text, onPick }: { label: string; text?: string; onPick: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const original = useRef(false);
  const pick = (asIs: boolean) => {
    original.current = asIs;
    input.current?.click();
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {text ? (
            <Button variant="outline" size="sm" aria-label={label}>
              <ImagePlus /> {text}
            </Button>
          ) : (
            <Button variant="ghost" size="icon-sm" aria-label={label} title="사진 넣기" className="text-muted-foreground">
              <ImagePlus />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => pick(false)}>
            <ImagePlus /> 사진 고르기
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => pick(true)}>
            <FileImage /> 원본 그대로 넣기
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label={`${label} 파일`}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // 같은 파일을 다시 골라도 불리게 한다.
          e.target.value = "";
          if (original.current) files.forEach((f) => originals.add(f));
          original.current = false;
          if (files.length) onPick(files);
        }}
      />
    </>
  );
}

/** 저장한 사진. 누르면 크게 보고, 거기서 지운다. */
export function ImageList({ images, onRemove, onRestore }: { images: StoredImage[]; onRemove: (id: string) => Promise<void>; onRestore: (id: string) => Promise<void> }) {
  const [open, setOpen] = useState<string>();
  const remove = (image: StoredImage) => {
    const at = images.indexOf(image);
    setOpen((images[at + 1] ?? images[at - 1])?.id);
    onRemove(image.id).then(
      () => toast("사진을 지웠습니다.", { action: { label: "되돌리기", onClick: () => void onRestore(image.id) } }),
      () => toast.error("사진을 지우지 못했습니다. 다시 시도해 주세요."),
    );
  };
  return (
    <>
      {images.length > 0 && (
        <div className={images.length > 1 ? GRID : "mt-2 flex"}>
          {images.map((image, i) => (
            <Thumb key={image.id} file={image.file} label={`사진 ${i + 1} 크게 보기`} single={images.length === 1} onOpen={() => setOpen(image.id)} />
          ))}
        </div>
      )}
      <ImageViewer images={images} openId={open} onOpen={setOpen} onRemove={remove} />
    </>
  );
}

/** 하나뿐이면 잘라 내지 않고 비율대로, 여럿이면 같은 크기의 칸으로 보여 준다. */
function Thumb({ file, label, single, onOpen }: { file: string; label: string; single: boolean; onOpen: () => void }) {
  const { url, failed, retry } = useFileUrl(file);
  if (failed) {
    return (
      <button type="button" onClick={retry} className={cn(TILE, "grid h-26 w-full place-content-center justify-items-center gap-1 px-2 text-xs text-muted-foreground")}>
        <ImageOff className="size-4" />
        아직 받지 못한 사진
        <span className="underline underline-offset-2">다시 받기</span>
      </button>
    );
  }
  return (
    <button type="button" aria-label={label} onClick={onOpen} className={cn(TILE, "cursor-zoom-in", single ? "max-w-full" : "aspect-square", !url && "h-26 w-26 animate-pulse")}>
      {url && <img src={url} alt="" draggable={false} className={single ? "max-h-64 max-w-full" : "size-full object-cover"} />}
    </button>
  );
}

export interface DraftImage {
  file: File;
  url: string;
}
/** 기록을 남기기 전까지 들고 있는 사진. 남기지 않고 닫으면 아무것도 저장되지 않는다. */
export function useDraftImages() {
  const [images, setImages] = useState<DraftImage[]>([]);
  const made = useRef(new Set<string>());
  useEffect(() => {
    const urls = made.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  return {
    images,
    async add(files: File[]) {
      const next = (await usable(files)).map((file) => ({ file, url: URL.createObjectURL(file) }));
      next.forEach((i) => made.current.add(i.url));
      setImages((now) => [...now, ...next]);
      return next;
    },
    clear(gone: DraftImage[]) {
      setImages((now) => now.filter((i) => !gone.includes(i)));
      gone.forEach((i) => URL.revokeObjectURL(i.url));
    },
  };
}

export function DraftImages({ images, onRemove }: { images: DraftImage[]; onRemove: (image: DraftImage) => void }) {
  if (!images.length) return null;
  return (
    <ul aria-label="넣을 사진" className={GRID}>
      {images.map((image) => (
        <li key={image.url} className={cn(TILE, "relative aspect-square")}>
          <img src={image.url} alt={image.file.name} draggable={false} className="size-full object-cover" />
          <Button size="icon-xs" variant="secondary" aria-label={`${image.file.name} 빼기`} className="absolute top-1 right-1 rounded-full shadow-sm" onClick={() => onRemove(image)}>
            <X />
          </Button>
        </li>
      ))}
    </ul>
  );
}
