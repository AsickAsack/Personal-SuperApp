import { Moon, PanelLeftClose, Sun, SunMoon } from "lucide-react";
import { useEffect, useState, type ComponentProps, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Hint } from "@/components/ui/tooltip";
import type { ThemeSetting } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useApp } from "./context";
import { FEATURES } from "./features";
import { hrefFor, useRoute } from "./router";
import { shortcut } from "./shortcut";

const THEMES = [
  { id: "system", label: "시스템 테마", icon: SunMoon },
  { id: "light", label: "라이트", icon: Sun },
  { id: "dark", label: "다크", icon: Moon },
] as const;

const WIDTH = "sidebar-width";
const clampWidth = (w: number) => Math.min(420, Math.max(208, w));

/** 사이드바의 한 줄. 기능별 메뉴에서도 같은 모양으로 쓴다. */
export function SidebarItem({ active, className, ...props }: ComponentProps<"button"> & { active?: boolean }) {
  return <button type="button" aria-current={active ? "page" : undefined} className={cn(sidebarItem, active && sidebarItemActive, className)} {...props} />;
}
export const sidebarItem =
  "flex h-7.5 w-full shrink-0 items-center gap-2 rounded-md px-2 text-left text-sm text-sidebar-foreground outline-none hover:bg-sidebar-accent/70 focus-visible:ring-2 focus-visible:ring-sidebar-ring [&_svg]:size-4 [&_svg]:shrink-0";
export const sidebarItemActive = "bg-sidebar-accent font-medium text-sidebar-accent-foreground";

export function SidebarHeading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-7 shrink-0 items-center justify-between pr-1 pl-2 text-xs font-medium text-muted-foreground">
      {children}
      {action}
    </div>
  );
}

/** 기능 화면 안에서 쓰면 내용이 왼쪽 사이드바의 기능 목록 아래에 나타난다. */
export function SidebarPanel({ children }: { children: ReactNode }) {
  const { panelSlot } = useApp();
  return panelSlot && createPortal(children, panelSlot);
}

export function Sidebar(props: { top?: ReactNode; setting: ThemeSetting; setSetting: (s: ThemeSetting) => void; onPanelSlot: (el: HTMLElement | null) => void }) {
  const { sidebarOpen, toggleSidebar } = useApp();
  const { feature } = useRoute();
  const [width, setWidth] = useState(() => clampWidth(Number(localStorage.getItem(WIDTH)) || 256));
  useEffect(() => localStorage.setItem(WIDTH, String(width)), [width]);
  const Theme = THEMES.find((t) => t.id === props.setting)!;

  const resize = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) setWidth(clampWidth(e.clientX));
  };

  return (
    <>
      {sidebarOpen && <div aria-hidden className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={toggleSidebar} />}
      <aside
        aria-label="사이드바"
        style={{ width }}
        className={cn(
          "relative flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:shadow-xl",
          !sidebarOpen && "hidden",
        )}
      >
        <div className="flex h-12 shrink-0 items-center justify-between pr-2 pl-4">
          <span className="text-sm font-semibold text-sidebar-accent-foreground">SuperApp</span>
          <Hint label="사이드바 접기" shortcut={shortcut("\\")}>
            <Button variant="ghost" size="icon-sm" aria-label="사이드바 접기" className="text-muted-foreground hover:bg-sidebar-accent" onClick={toggleSidebar}>
              <PanelLeftClose />
            </Button>
          </Hint>
        </div>
        <div className="flex shrink-0 flex-col gap-px px-2">
          {props.top}
          <nav aria-label="주 메뉴" className="flex flex-col gap-px max-md:hidden">
            {FEATURES.map(({ id, label, icon: Icon }) => (
              <a key={id} href={hrefFor(id)} draggable={false} aria-current={feature === id ? "page" : undefined} className={cn(sidebarItem, "cursor-default", feature === id && sidebarItemActive)}>
                <Icon className={feature === id ? "text-primary" : "text-muted-foreground"} />
                {label}
              </a>
            ))}
          </nav>
        </div>
        <div className="mx-4 mt-3 h-px shrink-0 bg-sidebar-border" />
        <div ref={props.onPanelSlot} className="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pt-2" />
        <div className="shrink-0 p-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarItem className="text-muted-foreground">
                <Theme.icon />
                {Theme.label}
              </SidebarItem>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top">
              <DropdownMenuRadioGroup value={props.setting} onValueChange={(v) => props.setSetting(v as ThemeSetting)}>
                {THEMES.map(({ id, label, icon: Icon }) => (
                  <DropdownMenuRadioItem key={id} value={id}>
                    <Icon /> {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div
          aria-hidden
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={resize}
          onDoubleClick={() => setWidth(256)}
          className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none transition-colors hover:bg-primary/20 active:bg-primary/30 max-md:hidden"
        />
      </aside>
    </>
  );
}

/** 폰의 하단 탭 */
export function BottomTabs() {
  const { feature } = useRoute();
  return (
    <nav aria-label="주 메뉴" className="flex shrink-0 border-t bg-sidebar md:hidden">
      {FEATURES.map(({ id, label, icon: Icon }) => (
        <a
          key={id}
          href={hrefFor(id)}
          aria-current={feature === id ? "page" : undefined}
          className={cn("flex flex-1 flex-col items-center gap-1 py-2 text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", feature === id && "font-medium text-primary")}
        >
          <Icon className="size-5" />
          {label}
        </a>
      ))}
    </nav>
  );
}
