import { useLayoutEffect, useMemo, useState } from "react";
import { useTheme } from "@/lib/theme";
import { motifUrl, parseThemes, type CharacterTheme } from "./themes";

const KEY = "character-theme";
const LIST_KEY = "character-themes";

export const savedCharacters = () => parseThemes(localStorage.getItem(LIST_KEY));
/** 백업에 든 테마 중 이 기기에 없는 것을 더한다. 화면을 다시 열어야 보인다. */
export function addCharacters(list: unknown) {
  const mine = savedCharacters();
  const added = parseThemes(JSON.stringify(list ?? [])).filter((t) => !mine.some((m) => m.id === t.id));
  if (added.length) localStorage.setItem(LIST_KEY, JSON.stringify([...mine, ...added]));
}

/** 밝기(라이트/다크)와 캐릭터 테마. 둘은 따로 고른다. */
export function useAppearance() {
  const { theme, setting, setSetting } = useTheme();
  const [chosen, setChosen] = useState(() => localStorage.getItem(KEY));
  const [characters, setCharacters] = useState(savedCharacters);
  // 지워진 테마를 가리키면 기본 테마(null)가 된다.
  const character = characters.find((t) => t.id === chosen) ?? null;
  const hue = character?.hue;
  const motif = character?.motif;

  useLayoutEffect(() => {
    const { dataset, style } = document.documentElement;
    if (hue === undefined || !motif) {
      delete dataset.character;
      style.removeProperty("--theme-hue");
      style.removeProperty("--theme-motif");
      return;
    }
    dataset.character = "";
    style.setProperty("--theme-hue", String(hue));
    style.setProperty("--theme-motif", motifUrl(motif));
  }, [hue, motif]);

  return useMemo(() => {
    const choose = (id: string | null) => {
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
      setChosen(id);
    };
    const save = (next: CharacterTheme[]) => {
      localStorage.setItem(LIST_KEY, JSON.stringify(next));
      setCharacters(next);
    };
    return {
      theme,
      brightness: setting,
      setBrightness: setSetting,
      characters,
      /** 고른 캐릭터 테마. 기본 테마면 null */
      character,
      chooseCharacter: choose,
      addCharacter(added: CharacterTheme) {
        save([...characters, added]);
        choose(added.id);
      },
      updateCharacter: (next: CharacterTheme) => save(characters.map((t) => (t.id === next.id ? next : t))),
      /** 목록에서 지운다. 쓰고 있던 테마면 기본 테마로 돌아간다. */
      removeCharacter(id: string) {
        save(characters.filter((t) => t.id !== id));
        if (chosen === id) choose(null);
      },
    };
  }, [theme, setting, setSetting, characters, character, chosen]);
}

export type Appearance = ReturnType<typeof useAppearance>;
