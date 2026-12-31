import { isTauri } from "@/data/db";

/** 링크는 앱 창이 아니라 기본 브라우저에서 연다. */
export async function openExternal(url: string) {
  if (!/^(https?|mailto|tel):/i.test(url)) return;
  if (isTauri()) await (await import("@tauri-apps/plugin-opener")).openUrl(url);
  else window.open(url, "_blank", "noopener");
}
