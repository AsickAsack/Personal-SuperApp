import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useFileUrl } from "@/app/useFileUrl";
import { useDraftImages, useSaveImages, type StoredImage } from "@/components/images";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** 대표 사진. 없거나 아직 받지 못했으면 fallback으로 자리를 채운다. */
export function Cover({ file, fallback, className }: { file: string | undefined; fallback?: ReactNode; className?: string }) {
  const { url } = useFileUrl(file);
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground/50 [&>svg]:size-6", className)}>
      {url ? <img src={url} alt="" draggable={false} className="size-full object-cover" /> : fallback}
    </span>
  );
}

export const chip =
  "h-8 rounded-full border px-3 text-sm whitespace-nowrap text-muted-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-foreground touch:h-9";

/** 여러 개 가운데 하나를 고르는 둥근 단추. 다시 누르면 고르지 않은 것이 된다. */
export function Choice<T extends string>({ label, options, value, onChange, children }: { label: string; options: { value: T; label: string }[]; value: T | null; onChange: (value: T | null) => void; children?: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(value === o.value ? null : o.value)} className={chip}>
          {o.label}
        </button>
      ))}
      {children}
    </div>
  );
}

/** 이미 저장한 사진을 고치는 창에서 보여 준다. */
export function SavedPhotos({ photos, onRemove }: { photos: StoredImage[]; onRemove: (id: string) => void }) {
  if (!photos.length) return null;
  return (
    <ul aria-label="저장한 사진" className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
      {photos.map((photo, i) => (
        <li key={photo.id} className="relative aspect-square">
          <Cover file={photo.file} className="size-full rounded-md border" />
          <Button type="button" size="icon-xs" variant="secondary" aria-label={`저장한 사진 ${i + 1} 빼기`} className="absolute top-1 right-1 rounded-full shadow-sm" onClick={() => onRemove(photo.id)}>
            <X />
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** 고르는 중인 사진과 함께 저장한다. 저장하지 못하면 알리고 false를 돌려주므로, 쓰던 글과 사진을 그대로 두면 된다. */
export function useSaveWithPhotos() {
  const draft = useDraftImages();
  const saveImages = useSaveImages();
  const [saving, setSaving] = useState(false);
  const save = async (store: (newPhotos: string[]) => Promise<void>) => {
    setSaving(true);
    const saved = draft.images.length
      ? await saveImages(draft.images.map((i) => i.file), store)
      : await store([]).then(() => true, () => (toast.error("저장하지 못했습니다. 다시 시도해 주세요."), false));
    setSaving(false);
    return saved;
  };
  return { draft, saving, save };
}

/** 지우고 되돌리기를 보여 준다. */
export const removeWithUndo = (message: string, repo: { remove: (id: string) => Promise<void>; restore: (id: string) => Promise<void> }, id: string) =>
  repo.remove(id).then(
    () => void toast(message, { action: { label: "되돌리기", onClick: () => void repo.restore(id) } }),
    () => void toast.error("지우지 못했습니다. 다시 시도해 주세요."),
  );
