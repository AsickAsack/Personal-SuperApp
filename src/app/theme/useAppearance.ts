import { useLayoutEffect, useMemo, useState } from "react";
import { useTheme } from "@/lib/theme";
import { motifUrl, parseCustom, resolveTheme, type CustomTheme } from "./themes";

const KEY = "character-theme";
const CUSTOM_KEY = "character-theme-custom";

/** 밝기(라이트/다크)와 캐릭터 테마. 둘은 따로 고른다. */
export function useAppearance() {
  const { theme, setting, setSetting } = useTheme();
  const [chosen, setChosen] = useState(() => localStorage.getItem(KEY));
  const [custom, setCustom] = useState(() => parseCustom(localStorage.getItem(CUSTOM_KEY)));
  const active = useMemo(() => resolveTheme(chosen, custom), [chosen, custom]);

  useLayoutEffect(() => {
    const { dataset, style } = document.documentElement;
    if (!active) {
      delete dataset.character;
      style.removeProperty("--theme-hue");
      style.removeProperty("--theme-motif");
      return;
    }
    dataset.character = active.id;
    style.setProperty("--theme-hue", String(active.hue));
    style.setProperty("--theme-motif", motifUrl(active.motif));
  }, [active]);

  return useMemo(
    () => ({
      theme,
      brightness: setting,
      setBrightness: setSetting,
      /** 고른 캐릭터 테마의 id. 기본 테마면 null */
      characterId: active?.id ?? null,
      setCharacter(id: string | null) {
        if (id) localStorage.setItem(KEY, id);
        else localStorage.removeItem(KEY);
        setChosen(id);
      },
      custom,
      setCustom(next: CustomTheme) {
        localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
        setCustom(next);
      },
    }),
    [theme, setting, setSetting, active, custom],
  );
}

export type Appearance = ReturnType<typeof useAppearance>;
