import { Check, ImagePlus, Moon, Sun, SunMoon, Trash2, type LucideIcon } from "lucide-react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { useApp } from "@/app/context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { CharacterImage } from "./Character";
import { MOTIFS } from "./themes";

const BRIGHTNESS = [
  { id: "system", label: "시스템", icon: SunMoon },
  { id: "light", label: "라이트", icon: Sun },
  { id: "dark", label: "다크", icon: Moon },
] as const;
const DEFAULT_HUE = 12;

/** 고른 즉시 화면에 적용되므로 저장 단추가 없다. */
export function ThemeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { appearance, repos } = useApp();
  const { brightness, setBrightness, characters, character, chooseCharacter, addCharacter, updateCharacter, removeCharacter } = appearance;

  const store = async (file: File, use: (image: string) => void) => {
    if (!file.type.startsWith("image/")) return void toast.error("이미지 파일만 넣을 수 있습니다.");
    try {
      use(await repos.files.add(file, { keep: true }));
    } catch (e) {
      toast.error("이미지를 넣지 못했습니다.", { description: (e as Error).message });
    }
  };
  const add = (file: File) =>
    store(file, (image) => addCharacter({ id: crypto.randomUUID(), name: file.name.normalize("NFC").replace(/\.[^.]+$/, ""), image, hue: DEFAULT_HUE, motif: "dot" }));

  /** 테마 목록은 이 기기에만 있어 이 이미지를 쓰는 곳은 여기뿐이다. */
  const release = (image: string) => void repos.files.release(image);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>테마</DialogTitle>
          <DialogDescription>메모, 캘린더, 프로젝트, 가계부에 모두 적용됩니다.</DialogDescription>
        </DialogHeader>
        <Choices label="밝기" options={BRIGHTNESS} value={brightness} onChange={setBrightness} />
        <div role="group" aria-label="캐릭터" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <ThemeCard name="기본" on={!character} onClick={() => chooseCharacter(null)}>
            <span className="text-2xl font-semibold text-muted-foreground">가</span>
          </ThemeCard>
          {characters.map((t) => (
            <ThemeCard key={t.id} name={t.name || "이름 없음"} hue={t.hue} on={character?.id === t.id} onClick={() => chooseCharacter(t.id)}>
              <CharacterImage image={t.image} className="size-20" />
            </ThemeCard>
          ))}
          <ImageInput label="캐릭터 추가" onPick={add}>
            {(pick) => (
              <button type="button" onClick={pick} className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input text-sm text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                <ImagePlus className="size-6" /> 캐릭터 추가
              </button>
            )}
          </ImageInput>
        </div>
        {character && (
          <div className="space-y-3 rounded-lg border p-3 text-sm">
            <div className="flex items-center gap-2">
              <Input aria-label="테마 이름" value={character.name} maxLength={30} onChange={(e) => updateCharacter({ ...character, name: e.target.value })} />
              <ImageInput label="이미지 바꾸기" onPick={(file) => store(file, (image) => (updateCharacter({ ...character, image }), release(character.image)))}>
                {(pick) => (
                  <Button variant="outline" size="sm" onClick={pick}>
                    이미지 바꾸기
                  </Button>
                )}
              </ImageInput>
              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => (removeCharacter(character.id), release(character.image))}>
                <Trash2 /> 지우기
              </Button>
            </div>
            <label className="flex items-center gap-3">
              색
              <input type="range" min={0} max={359} value={character.hue} onChange={(e) => updateCharacter({ ...character, hue: Number(e.target.value) })} className="theme-hue-slider min-w-0 flex-1" />
            </label>
            <div className="flex items-center gap-3">
              무늬
              <Choices label="무늬" options={MOTIFS} value={character.motif} onChange={(motif) => updateCharacter({ ...character, motif })} />
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">배경이 투명한 PNG가 가장 잘 어울립니다. 이미지는 이 기기에만 저장됩니다.</p>
      </DialogContent>
    </Dialog>
  );
}

function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit gap-0.5 rounded-lg bg-muted p-0.5">
      {options.map(({ id, label, icon: Icon }) => (
        <Button key={id} variant="ghost" size="sm" aria-pressed={value === id} className={cn("text-muted-foreground", value === id && "bg-background text-foreground shadow-xs")} onClick={() => onChange(id)}>
          {Icon && <Icon />} {label}
        </Button>
      ))}
    </div>
  );
}

function ImageInput({ label, onPick, children }: { label: string; onPick: (file: File) => void; children: (pick: () => void) => ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      {children(() => input.current?.click())}
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label={`${label} 파일`}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // 같은 파일을 다시 골라도 동작하게 한다.
          if (file) onPick(file);
        }}
      />
    </>
  );
}

function ThemeCard({ name, hue, on, onClick, children }: { name: string; hue?: number; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} aria-label={name} onClick={onClick} className={cn("relative overflow-hidden rounded-xl border text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "border-primary ring-1 ring-primary" : "hover:border-ring")}>
      <span className={cn("grid h-26 place-items-center", hue === undefined ? "bg-muted" : "theme-swatch")} style={{ "--swatch-hue": hue } as CSSProperties}>
        {children}
      </span>
      <span className="block truncate px-2.5 py-2 text-sm font-medium">{name}</span>
      {on && (
        <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-3.5" />
        </span>
      )}
    </button>
  );
}
