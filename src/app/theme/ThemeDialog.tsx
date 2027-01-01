import { Check, ImagePlus, Moon, Sun, SunMoon } from "lucide-react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { useApp } from "@/app/context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Character } from "./Character";
import { CHARACTER_THEMES, CUSTOM_ID } from "./themes";

const BRIGHTNESS = [
  { id: "system", label: "시스템", icon: SunMoon },
  { id: "light", label: "라이트", icon: Sun },
  { id: "dark", label: "다크", icon: Moon },
] as const;
const DEFAULT_HUE = 12;

/** 고른 즉시 화면에 적용되므로 저장 단추가 없다. */
export function ThemeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { appearance, repos } = useApp();
  const { brightness, setBrightness, characterId, setCharacter, custom, setCustom } = appearance;
  const input = useRef<HTMLInputElement>(null);

  const addImage = async (file: File) => {
    if (!file.type.startsWith("image/")) return void toast.error("이미지 파일만 넣을 수 있습니다.");
    try {
      const image = await repos.files.add(file);
      setCustom({ image, hue: custom?.hue ?? DEFAULT_HUE });
      setCharacter(CUSTOM_ID);
    } catch (e) {
      toast.error("이미지를 넣지 못했습니다.", { description: (e as Error).message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>테마</DialogTitle>
          <DialogDescription>메모, 캘린더, 프로젝트, 가계부에 모두 적용됩니다.</DialogDescription>
        </DialogHeader>
        <div role="group" aria-label="밝기" className="flex w-fit gap-0.5 rounded-lg bg-muted p-0.5">
          {BRIGHTNESS.map(({ id, label, icon: Icon }) => (
            <Button key={id} variant="ghost" size="sm" aria-pressed={brightness === id} className={cn("text-muted-foreground", brightness === id && "bg-background text-foreground shadow-xs")} onClick={() => setBrightness(id)}>
              <Icon /> {label}
            </Button>
          ))}
        </div>
        <div role="group" aria-label="캐릭터" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <ThemeCard name="기본" about="캐릭터 없이 차분하게" on={characterId === null} onClick={() => setCharacter(null)}>
            <span className="text-2xl font-semibold text-muted-foreground">가</span>
          </ThemeCard>
          {CHARACTER_THEMES.map((t) => (
            <ThemeCard key={t.id} name={t.name} about={t.about} hue={t.hue} on={characterId === t.id} onClick={() => setCharacter(t.id)}>
              <Character id={t.id} className="size-20" />
            </ThemeCard>
          ))}
          <ThemeCard name="내 캐릭터" about="이미지와 색을 직접" hue={custom?.hue} on={characterId === CUSTOM_ID} onClick={() => (custom ? setCharacter(CUSTOM_ID) : input.current?.click())}>
            {custom ? <Character id={CUSTOM_ID} className="size-20" /> : <ImagePlus className="size-7 text-muted-foreground" />}
          </ThemeCard>
        </div>
        {characterId === CUSTOM_ID && custom && (
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <label className="flex min-w-0 flex-1 items-center gap-3 text-sm">
              색
              <input type="range" min={0} max={359} value={custom.hue} onChange={(e) => setCustom({ ...custom, hue: Number(e.target.value) })} className="theme-hue-slider min-w-0 flex-1" />
            </label>
            <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
              이미지 바꾸기
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">내 캐릭터에는 배경이 투명한 PNG가 가장 잘 어울립니다. 이미지는 이 기기에만 저장됩니다.</p>
        <input
          ref={input}
          type="file"
          accept="image/*"
          aria-label="내 캐릭터 이미지"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // 같은 파일을 다시 골라도 동작하게 한다.
            if (file) void addImage(file);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function ThemeCard({ name, about, hue, on, onClick, children }: { name: string; about: string; hue?: number; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} aria-label={name} onClick={onClick} className={cn("relative overflow-hidden rounded-xl border text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "border-primary ring-1 ring-primary" : "hover:border-ring")}>
      <span className={cn("grid h-26 place-items-center", hue === undefined ? "bg-muted" : "theme-swatch")} style={{ "--swatch-hue": hue } as CSSProperties}>
        {children}
      </span>
      <span className="block px-2.5 py-2">
        <span className="block text-sm font-medium">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">{about}</span>
      </span>
      {on && (
        <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-3.5" />
        </span>
      )}
    </button>
  );
}
