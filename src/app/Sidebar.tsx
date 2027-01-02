import { Palette, PanelLeftClose, Search, Settings } from "lucide-react";
import { useEffect, useState, type ComponentProps, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/tooltip";
import { TOUCH, useKeyboard, useMedia } from "@/lib/screen";
import { cn } from "@/lib/utils";
import { useApp } from "./context";
import { FEATURES } from "./features";
import { hrefFor, useRoute } from "./router";
import { shortcut } from "./shortcut";
import { SettingsDialog } from "./settings/SettingsDialog";
import { SyncButton } from "./sync/SyncButton";
import { SpaceSwitcher } from "./SpaceSwitcher";
import { Character, Companion } from "./theme/Character";
import { ThemeDialog } from "./theme/ThemeDialog";
import { UpdateItem } from "./update/UpdateItem";

const WIDTH = "sidebar-width";
const clampWidth = (w: number) => Math.min(420, Math.max(208, w));

/** 사이드바의 한 줄. 기능별 메뉴에서도 같은 모양으로 쓴다. */
export function SidebarItem({ active, className, ...props }: ComponentProps<"button"> & { active?: boolean }) {
  return <button type="button" aria-current={active ? "page" : undefined} className={cn(sidebarItem, active && sidebarItemActive, className)} {...props} />;
}
export const sidebarItem =
  "flex h-7.5 w-full shrink-0 touch:h-10 items-center gap-2 rounded-md px-2 text-left text-sm text-sidebar-foreground transition-colors outline-none hover:bg-sidebar-accent/70 focus-visible:ring-2 focus-visible:ring-sidebar-ring [&_svg]:size-4 [&_svg]:shrink-0";
export const sidebarItemActive = "bg-sidebar-accent font-medium text-sidebar-accent-foreground";

export function SidebarHeading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-7 shrink-0 touch:h-9 items-center justify-between pr-1 pl-2 text-xs font-medium text-muted-foreground">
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

export function Sidebar(props: { top?: ReactNode; onPanelSlot: (el: HTMLElement | null) => void }) {
  const { sidebarOpen, toggleSidebar } = useApp();
  const { feature } = useRoute();
  const [width, setWidth] = useState(() => clampWidth(Number(localStorage.getItem(WIDTH)) || 256));
  useEffect(() => localStorage.setItem(WIDTH, String(width)), [width]);
  const [themeOpen, setThemeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // 키보드가 올라오거나 폰을 가로로 들어 낮아지면 기능 목록과 아래 줄들을 치우거나 한 줄로 줄여, 메모 목록 같은 본문이 먼저 보이게 한다.
  const keyboard = useKeyboard();
  const low = useMedia("(max-height: 30rem)") && TOUCH;

  const resize = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) setWidth(clampWidth(e.clientX));
  };

  return (
    <>
      <div aria-hidden data-back={sidebarOpen || undefined} className={cn("fixed inset-0 z-30 bg-black/30 transition-opacity duration-200 md:hidden", !sidebarOpen && "pointer-events-none opacity-0")} onClick={toggleSidebar} />
      <aside
        aria-label="사이드바"
        inert={!sidebarOpen}
        // 접으면 폭은 그대로 두고 왼쪽 밖으로 밀어낸다. 안의 글자가 눌려 줄바꿈되지 않고, 본문은 그만큼 넓어진다.
        style={{ width, marginLeft: sidebarOpen ? 0 : -width }}
        className={cn(
          "theme-pattern relative flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[margin,visibility] duration-250 ease-soft max-md:fixed max-md:max-w-[86vw] max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:shadow-xl",
          !sidebarOpen && "invisible",
        )}
      >
        <div className="flex h-12 shrink-0 items-center gap-1 px-2">
          <SpaceSwitcher />
          <Character className="size-7" />
          <Hint label="사이드바 접기" shortcut={shortcut("\\")}>
            <Button variant="ghost" size="icon-sm" aria-label="사이드바 접기" className="text-muted-foreground hover:bg-sidebar-accent" onClick={toggleSidebar}>
              <PanelLeftClose />
            </Button>
          </Hint>
        </div>
        <div className="flex shrink-0 flex-col gap-px px-2">
          {props.top}
          <nav aria-label="주 메뉴" className={cn("flex flex-col gap-px max-md:hidden", low && "flex-row", keyboard && "hidden")}>
            {FEATURES.map(({ id, label, icon: Icon }) => (
              <a key={id} href={hrefFor(id)} draggable={false} aria-label={label} aria-current={feature === id ? "page" : undefined} className={cn(sidebarItem, "cursor-default", low && "w-0 flex-1 justify-center", feature === id && sidebarItemActive)}>
                <Icon className={feature === id ? "text-primary" : "text-muted-foreground"} />
                {!low && label}
              </a>
            ))}
          </nav>
        </div>
        <div className={cn("mx-4 mt-3 h-px shrink-0 bg-sidebar-border", (keyboard || low) && "mt-1")} />
        <div ref={props.onPanelSlot} className="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pt-2" />
        {!keyboard && !low && <Companion />}
        <div className={cn("shrink-0 p-2", low && "flex py-1 *:w-auto *:min-w-0 *:gap-1.5 *:px-1.5 *:text-xs", keyboard && "hidden")}>
          <SyncButton />
          <SidebarItem className="text-muted-foreground" aria-label="테마" onClick={() => setThemeOpen(true)}>
            <Palette /> {!low && "테마"}
          </SidebarItem>
          <SidebarItem className="text-muted-foreground" aria-label="설정" onClick={() => setSettingsOpen(true)}>
            <Settings /> {!low && "설정"}
          </SidebarItem>
          <UpdateItem />
          <ThemeDialog open={themeOpen} onOpenChange={setThemeOpen} />
          <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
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
export function BottomTabs({ onSearch }: { onSearch: () => void }) {
  const { feature } = useRoute();
  // 키보드가 올라와 있는 동안은 감춰서 쓰는 자리를 넓힌다.
  if (useKeyboard()) return null;
  const tab = "flex flex-1 flex-col items-center gap-1 py-2 text-xs text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5";
  return (
    <nav aria-label="주 메뉴" className="flex shrink-0 border-t bg-sidebar md:hidden">
      {FEATURES.map(({ id, label, icon: Icon, Badge }) => (
        <a
          key={id}
          href={hrefFor(id)}
          aria-current={feature === id ? "page" : undefined}
          className={cn(tab, feature === id && "font-medium text-primary")}
        >
          <span className="relative">
            <Icon />
            {Badge && <Badge />}
          </span>
          {label}
        </a>
      ))}
      <button type="button" className={tab} onClick={onSearch}>
        <Search />
        검색
      </button>
    </nav>
  );
}
