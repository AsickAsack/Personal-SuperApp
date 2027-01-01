import { useEffect, useState } from "react";
import { useApp, useRepos } from "@/app/context";
import type { FeatureId } from "@/app/router";
import { cn } from "@/lib/utils";
import { CHARACTER_THEMES, CUSTOM_ID } from "./themes";

/** 캐릭터 그림. id가 없으면 지금 고른 테마의 캐릭터이고, 기본 테마면 아무것도 그리지 않는다. */
export function Character({ id, className }: { id?: string; className?: string }) {
  const { appearance } = useApp();
  const shown = id ?? appearance.characterId;
  if (shown === CUSTOM_ID) return appearance.custom && <CustomCharacter image={appearance.custom.image} className={className} />;
  const Art = CHARACTER_THEMES.find((t) => t.id === shown)?.Art;
  return Art ? (
    <svg viewBox="0 0 120 120" aria-hidden className={cn("shrink-0", className)}>
      <Art />
    </svg>
  ) : null;
}

function CustomCharacter({ image, className }: { image: string; className?: string }) {
  const { files } = useRepos();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let current = true;
    setUrl(undefined);
    files.resolve(image).then((found) => current && setUrl(found), () => undefined);
    return () => void (current = false);
  }, [files, image]);
  return url ? <img src={url} alt="" draggable={false} className={cn("shrink-0 object-contain", className)} /> : <span className={cn("shrink-0", className)} />;
}

/** 사이드바 아래에 앉아 있는 캐릭터. 누르면 통통 뛴다. */
export function Companion({ feature }: { feature: FeatureId }) {
  const { appearance } = useApp();
  const [hops, setHops] = useState(0);
  if (!appearance.characterId) return null;
  const line = CHARACTER_THEMES.find((t) => t.id === appearance.characterId)?.lines[feature];
  return (
    <div className="flex shrink-0 items-end gap-1 px-3 pt-2 [@media(max-height:600px)]:hidden">
      <button type="button" aria-label="캐릭터 쓰다듬기" onClick={() => setHops((n) => n + 1)} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
        <span key={hops} className={cn("block", hops > 0 && "character-hop")}>
          <Character className="size-20" />
        </span>
      </button>
      {line && <p className="mb-8 min-w-0 rounded-xl rounded-bl-sm border border-sidebar-border bg-background px-2.5 py-1.5 text-xs leading-snug text-sidebar-foreground">{line}</p>}
    </div>
  );
}
