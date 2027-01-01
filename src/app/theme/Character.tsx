import { useEffect, useState } from "react";
import { useApp, useRepos } from "@/app/context";
import { cn } from "@/lib/utils";

/** 지금 고른 테마의 캐릭터. 기본 테마면 아무것도 그리지 않는다. */
export function Character({ className }: { className?: string }) {
  const { character } = useApp().appearance;
  return character && <CharacterImage image={character.image} className={className} />;
}

export function CharacterImage({ image, className }: { image: string; className?: string }) {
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
export function Companion() {
  const { character } = useApp().appearance;
  const [hops, setHops] = useState(0);
  if (!character) return null;
  return (
    <div className="shrink-0 px-3 pt-2 [@media(max-height:600px)]:hidden">
      <button type="button" aria-label="캐릭터 쓰다듬기" onClick={() => setHops((n) => n + 1)} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
        <span key={hops} className={cn("block", hops > 0 && "character-hop")}>
          <CharacterImage image={character.image} className="block size-24" />
        </span>
      </button>
    </div>
  );
}
