import { PanelLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useApp } from "./context";
import { shortcut } from "./shortcut";

/** 모든 화면 맨 위의 한 줄. 왼쪽은 제목이나 경로, 오른쪽(actions)은 버튼. */
export function PageHeader({ title, children, actions, className, sidebarButton = true }: { sidebarButton?: boolean; title?: ReactNode; children?: ReactNode; actions?: ReactNode; className?: string }) {
  const { sidebarOpen, toggleSidebar } = useApp();
  return (
    <header className={cn("theme-pattern relative flex h-12 shrink-0 items-center gap-1 px-3", className)}>
      {sidebarButton && <Hint label="사이드바 열기" shortcut={shortcut("\\")}>
        <Button variant="ghost" size="icon-sm" aria-label="사이드바 열기" className={cn("text-muted-foreground duration-250 ease-soft", sidebarOpen && "md:invisible md:-ml-9 md:opacity-0")} onClick={toggleSidebar}>
          <PanelLeft />
        </Button>
      </Hint>}
      {title && <h1 className="truncate px-1.5 text-sm font-semibold">{title}</h1>}
      <div className="flex min-w-0 flex-1 items-center gap-1">{children}</div>
      {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
    </header>
  );
}
