import { useEffect, useState } from "react";

export type ThemeSetting = "system" | "light" | "dark";
const KEY = "theme";
const media = window.matchMedia("(prefers-color-scheme: dark)");

export function useTheme() {
  const [setting, setSetting] = useState<ThemeSetting>(
    () => (localStorage.getItem(KEY) as ThemeSetting | null) ?? "system",
  );
  const [systemDark, setSystemDark] = useState(media.matches);

  useEffect(() => {
    const onChange = () => setSystemDark(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const theme: "light" | "dark" = setting === "system" ? (systemDark ? "dark" : "light") : setting;

  useEffect(() => {
    localStorage.setItem(KEY, setting);
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }, [setting, theme]);

  return { theme, setting, setSetting };
}
