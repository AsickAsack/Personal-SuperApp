import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { toast, Toaster } from "sonner";
import { Search } from "lucide-react";
import { useReloadMessage } from "@/app/backup/reload";
import { finishWork, useSafeClose } from "@/app/closing";
import { CommandPalette } from "@/app/CommandPalette";
import { AppContext } from "@/app/context";
import { FEATURES } from "@/app/features";
import { openNote, useRoute } from "@/app/router";
import { shortcut, useShortcut } from "@/app/shortcut";
import { NavRail } from "@/app/NavRail";
import { BottomTabs, Sidebar, SidebarItem } from "@/app/Sidebar";
import { useBackButton } from "@/app/useBackButton";
import { useFileDropGuard } from "@/app/useFileDropGuard";
import { useKeepPlace } from "@/app/useKeepPlace";
import { useSidebar } from "@/app/useSidebar";
import { useSpaces } from "@/app/useSpaces";
import { useAppearance } from "@/app/theme/useAppearance";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Storage } from "@/data";
import type { Space } from "@/data/spaces";
import { useReminders } from "@/features/calendar/useReminders";
import { useSharedPlaces } from "@/features/reviews/food/shared";
import { useCardAlerts } from "@/features/ledger/useAlertItems";
import { useAutoLock } from "@/features/notes/useAutoLock";

export default function App({ storage }: { storage: Storage }) {
  const current = useSpaces(storage);
  return current && <Workspace storage={storage} {...current} />;
}

function Workspace({ storage, spaces, space }: { storage: Storage; spaces: Space[]; space: Space }) {
  const repos = useMemo(() => storage.openSpace(space.id), [storage, space.id]);
  const appearance = useAppearance();
  const { theme } = appearance;
  const route = useRoute();
  const [panelSlot, setPanelSlot] = useState<HTMLElement | null>(null);
  const { open: sidebarOpen, toggle: toggleSidebar } = useSidebar(route);
  const [searching, setSearching] = useState(false);
  useSafeClose(repos);
  useReloadMessage();
  useKeepPlace();
  useFileDropGuard();
  useBackButton(useCallback(() => finishWork(repos), [repos]));
  useAutoLock(repos.notes);
  useCardAlerts(storage.inbox);
  useSharedPlaces();
  useEffect(() => {
    // 화면에서 따로 처리하지 않은 저장 실패도 조용히 지나가지 않게 한다.
    const onFail = (e: PromiseRejectionEvent) => void toast.error("처리하지 못한 오류가 생겼습니다.", { id: "unhandled", description: String(e.reason) });
    window.addEventListener("unhandledrejection", onFail);
    return () => window.removeEventListener("unhandledrejection", onFail);
  }, []);
  useShortcut("Backslash", toggleSidebar);
  useShortcut("KeyK", () => setSearching((v) => !v));
  useShortcut("KeyN", () => void repos.notes.create().then((n) => openNote(n.id)));

  const context = useMemo(
    () => ({ repos, spaces, space, theme, appearance, sidebarOpen, toggleSidebar, panelSlot }),
    [repos, spaces, space, theme, appearance, sidebarOpen, toggleSidebar, panelSlot],
  );
  const { Page } = FEATURES.find((f) => f.id === route.feature)!;

  return (
    <AppContext value={context}>
      <TooltipProvider>
        <div className="flex h-full flex-col">
          <div className="flex min-h-0 flex-1 overflow-clip">
            <NavRail onSearch={() => setSearching(true)} />
            <Sidebar
              top={
                <SidebarItem className="mb-1.5 border border-sidebar-border bg-background text-muted-foreground hover:bg-background" onClick={() => setSearching(true)}>
                  <Search /> 검색
                  <kbd className="ml-auto font-sans text-xs opacity-70 touch:hidden">{shortcut("K")}</kbd>
                </SidebarItem>
              }
              onPanelSlot={setPanelSlot} />
            <main className="@container/main flex min-h-0 min-w-0 flex-1 flex-col">
              <Suspense>
                {/* 공간을 바꾸면 화면을 새로 시작해, 열어 둔 창이나 고른 항목이 다른 공간으로 넘어가지 않게 한다. */}
                {/* 전체를 서서히 나타내지 않는다. 늘 같은 자리에 있는 맨 윗줄의 단추까지 사라졌다 나타나 깜빡인다. 움직임은 본문에만 둔다. */}
                <div key={`${space.id}/${route.feature}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
                  <Page />
                </div>
              </Suspense>
            </main>
          </div>
          <BottomTabs onSearch={() => setSearching(true)} />
        </div>
        <Reminders storage={storage} spaces={spaces} />
        <CommandPalette open={searching} onOpenChange={setSearching} />
        <Toaster theme={theme} position="bottom-right" toastOptions={{ style: { fontFamily: "inherit" } }} />
      </TooltipProvider>
    </AppContext>
  );
}

function Reminders(props: { storage: Storage; spaces: Space[] }) {
  useReminders(props.storage, props.spaces);
  return null;
}
