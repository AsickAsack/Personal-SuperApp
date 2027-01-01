import { useCallback, useEffect, useState } from "react";
import { useLayout } from "@/lib/screen";
import type { Route } from "./router";

const KEY = "sidebar-open";

/**
 * 사이드바를 펼쳤는지. 컴퓨터는 하나로 기억한다. 펼친 폴드는 본문이 좁아 기능마다 따로 기억하고,
 * 처음에는 고를 것이 많은 메모와 가계부에서만 편다. 폰에서는 서랍이라 기억하지 않는다.
 */
export function useSidebar(route: Route) {
  const layout = useLayout();
  const [drawer, setDrawer] = useState(false);
  const key = layout === "rail" ? `${KEY}:${route.feature}` : KEY;
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const stored = saved[key] ?? { 1: true, 0: false }[localStorage.getItem(key) ?? ""] ?? (layout === "desktop" || route.feature === "notes" || route.feature === "ledger");
  const open = layout === "phone" ? drawer : stored;

  const toggle = useCallback(() => {
    if (layout === "phone") return setDrawer((v) => !v);
    localStorage.setItem(key, open ? "0" : "1");
    setSaved((all) => ({ ...all, [key]: !open }));
  }, [layout, key, open]);

  // 폰에서는 화면을 옮기거나 기기를 펼치면 서랍을 닫는다.
  useEffect(() => setDrawer(false), [route, layout]);

  return { open, toggle };
}
