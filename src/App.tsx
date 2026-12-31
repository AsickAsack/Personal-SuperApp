import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Toaster } from "sonner";
import { AppContext } from "@/app/context";
import { FEATURES } from "@/app/features";
import { useRoute } from "@/app/router";
import { useShortcut } from "@/app/shortcut";
import { BottomTabs, Sidebar } from "@/app/Sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Repositories } from "@/data";
import { useReminders } from "@/features/calendar/useReminders";
import { useTheme } from "@/lib/theme";

const SIDEBAR = "sidebar-open";
const isWide = () => window.matchMedia("(min-width: 768px)").matches;

export default function App({ repos }: { repos: Repositories }) {
  const { theme, setting, setSetting } = useTheme();
  const route = useRoute();
  const [panelSlot, setPanelSlot] = useState<HTMLElement | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => isWide() && localStorage.getItem(SIDEBAR) !== "0");
  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => {
      if (isWide()) localStorage.setItem(SIDEBAR, open ? "0" : "1");
      return !open;
    });
  }, []);
  useShortcut("Backslash", toggleSidebar);
  // 폰에서는 화면을 옮기면 서랍을 닫는다.
  useEffect(() => {
    if (!isWide()) setSidebarOpen(false);
  }, [route]);

  const context = useMemo(
    () => ({ repos, theme, sidebarOpen, toggleSidebar, panelSlot }),
    [repos, theme, sidebarOpen, toggleSidebar, panelSlot],
  );
  const { Page } = FEATURES.find((f) => f.id === route.feature)!;

  return (
    <AppContext value={context}>
      <TooltipProvider>
        <div className="flex h-full flex-col">
          <div className="flex min-h-0 flex-1">
            <Sidebar setting={setting} setSetting={setSetting} onPanelSlot={setPanelSlot} />
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              <Suspense>
                <Page />
              </Suspense>
            </main>
          </div>
          <BottomTabs />
        </div>
        <Reminders />
        <Toaster theme={theme} position="bottom-right" toastOptions={{ style: { fontFamily: "inherit" } }} />
      </TooltipProvider>
    </AppContext>
  );
}

function Reminders() {
  useReminders();
  return null;
}
