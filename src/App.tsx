import { CalendarDays, Moon, NotebookPen, Sun, SunMoon, WalletCards } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Repositories } from "@/data";
import { NotesPage } from "@/features/notes/NotesPage";
import { useTheme, type ThemeSetting } from "@/lib/theme";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "notes", label: "메모", icon: NotebookPen },
  { id: "calendar", label: "일정", icon: CalendarDays },
  { id: "ledger", label: "가계부", icon: WalletCards },
] as const;
type TabId = (typeof TABS)[number]["id"];

const THEMES: Record<ThemeSetting, { label: string; icon: typeof Sun; next: ThemeSetting }> = {
  system: { label: "시스템 테마", icon: SunMoon, next: "light" },
  light: { label: "라이트", icon: Sun, next: "dark" },
  dark: { label: "다크", icon: Moon, next: "system" },
};

export default function App({ repos }: { repos: Repositories }) {
  const [tab, setTab] = useState<TabId>("notes");
  const { theme, setting, setSetting } = useTheme();
  const ThemeIcon = THEMES[setting].icon;

  return (
    <div className="flex h-full flex-col md:flex-row">
      <main className="flex min-h-0 min-w-0 flex-1 flex-col md:order-2">
        {tab === "notes" && <NotesPage repo={repos.notes} theme={theme} />}
        {tab === "calendar" && <ComingSoon title="일정" text="월/주 보기와 반복 일정은 4단계에서 만듭니다." />}
        {tab === "ledger" && <ComingSoon title="가계부" text="수입/지출 입력과 월별 합계는 3단계에서 만듭니다." />}
      </main>

      <nav
        aria-label="주 메뉴"
        className="flex shrink-0 border-t bg-sidebar md:order-1 md:w-44 md:flex-col md:gap-0.5 md:border-t-0 md:border-r md:p-2"
      >
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 py-2 text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "md:flex-none md:flex-row md:gap-2.5 md:rounded-md md:px-2.5 md:text-sm md:hover:bg-sidebar-accent",
              tab === id && "font-medium text-foreground md:bg-sidebar-accent",
            )}
          >
            <Icon className="size-5 md:size-4" />
            {label}
          </button>
        ))}
        <Button
          variant="ghost"
          onClick={() => setSetting(THEMES[setting].next)}
          className="h-auto flex-1 flex-col gap-1 rounded-none py-2 text-xs font-normal text-muted-foreground md:mt-auto md:flex-none md:flex-row md:justify-start md:gap-2.5 md:rounded-md md:px-2.5 md:text-sm"
        >
          <ThemeIcon className="size-5 md:size-4" />
          {THEMES[setting].label}
        </Button>
      </nav>
    </div>
  );
}

function ComingSoon({ title, text }: { title: string; text: string }) {
  return (
    <div className="p-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
