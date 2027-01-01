import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { toast, Toaster } from "sonner";
import { Search } from "lucide-react";
import { useSafeClose } from "@/app/closing";
import { CommandPalette } from "@/app/CommandPalette";
import { AppContext } from "@/app/context";
import { FEATURES } from "@/app/features";
import { openNote, useRoute } from "@/app/router";
import { shortcut, useShortcut } from "@/app/shortcut";
import { BottomTabs, Sidebar, SidebarItem } from "@/app/Sidebar";
import { useAppearance } from "@/app/theme/useAppearance";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Repositories } from "@/data";
import { useReminders } from "@/features/calendar/useReminders";
import { useAutoLock } from "@/features/notes/useAutoLock";

const SIDEBAR = "sidebar-open";
const isWide = () => window.matchMedia("(min-width: 768px)").matches;

export default function App({ repos }: { repos: Repositories }) {
  const appearance = useAppearance();
  const { theme } = appearance;
  const route = useRoute();
  const [panelSlot, setPanelSlot] = useState<HTMLElement | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => isWide() && localStorage.getItem(SIDEBAR) !== "0");
  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => {
      if (isWide()) localStorage.setItem(SIDEBAR, open ? "0" : "1");
      return !open;
    });
  }, []);
  const [searching, setSearching] = useState(false);
  useSafeClose(repos);
  useAutoLock(repos.notes);
  useEffect(() => {
    // 화면에서 따로 처리하지 않은 저장 실패도 조용히 지나가지 않게 한다.
    const onFail = (e: PromiseRejectionEvent) => void toast.error("처리하지 못한 오류가 생겼습니다.", { id: "unhandled", description: String(e.reason) });
    window.addEventListener("unhandledrejection", onFail);
    return () => window.removeEventListener("unhandledrejection", onFail);
  }, []);
  useShortcut("Backslash", toggleSidebar);
  useShortcut("KeyK", () => setSearching((v) => !v));
  useShortcut("KeyN", () => void repos.notes.create().then((n) => openNote(n.id)));
  // 폰에서는 화면을 옮기면 서랍을 닫는다.
  useEffect(() => {
    if (!isWide()) setSidebarOpen(false);
  }, [route]);

  const context = useMemo(
    () => ({ repos, theme, appearance, sidebarOpen, toggleSidebar, panelSlot }),
    [repos, theme, appearance, sidebarOpen, toggleSidebar, panelSlot],
  );
  const { Page } = FEATURES.find((f) => f.id === route.feature)!;

  return (
    <AppContext value={context}>
      <TooltipProvider>
        <div className="flex h-full flex-col">
          <div className="flex min-h-0 flex-1 overflow-clip">
            <Sidebar
              top={
                <SidebarItem className="mb-1.5 border border-sidebar-border bg-background text-muted-foreground hover:bg-background" onClick={() => setSearching(true)}>
                  <Search /> 검색
                  <kbd className="ml-auto font-sans text-xs opacity-70">{shortcut("K")}</kbd>
                </SidebarItem>
              }
              onPanelSlot={setPanelSlot} />
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              <Suspense>
                <div key={route.feature} className="flex min-h-0 min-w-0 flex-1 animate-fade flex-col">
                  <Page />
                </div>
              </Suspense>
            </main>
          </div>
          <BottomTabs />
        </div>
        <Reminders />
        <CommandPalette open={searching} onOpenChange={setSearching} />
        <Toaster theme={theme} position="bottom-right" toastOptions={{ style: { fontFamily: "inherit" } }} />
      </TooltipProvider>
    </AppContext>
  );
}

function Reminders() {
  useReminders();
  return null;
}
