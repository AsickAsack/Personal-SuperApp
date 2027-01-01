import { PanelLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useApp } from "./context";
import { shortcut } from "./shortcut";

/** narrowRow 안에서 둘째 줄로 내릴 것에 다는 클래스. 넓은 곳에서는 아무 일도 하지 않는다. */
export const secondRow = "@max-2xl/main:order-2";

/**
 * 모든 화면 맨 위의 한 줄. 왼쪽은 제목이나 경로, 오른쪽(actions)은 버튼.
 * twoRows를 켜면 좁은 칸에서 children과 secondRow를 단 actions가 둘째 줄로 내려간다.
 */
export function PageHeader({ title, children, actions, className, sidebarButton = true, twoRows }: { twoRows?: boolean; sidebarButton?: boolean; title?: ReactNode; children?: ReactNode; actions?: ReactNode; className?: string }) {
  const { sidebarOpen, toggleSidebar } = useApp();
  return (
    <header className={cn("theme-pattern relative flex h-12 shrink-0 items-center gap-1 px-3", twoRows && "@max-2xl/main:h-auto @max-2xl/main:flex-wrap @max-2xl/main:gap-y-0 @max-2xl/main:pt-2 @max-2xl/main:pb-2", className)}>
      {sidebarButton && <Hint label="사이드바 열기" shortcut={shortcut("\\")}>
        <Button variant="ghost" size="icon-sm" aria-label="사이드바 열기" className={cn("text-muted-foreground duration-250 ease-soft", sidebarOpen && "md:invisible md:-ml-9 md:opacity-0")} onClick={toggleSidebar}>
          <PanelLeft />
        </Button>
      </Hint>}
      {title && <h1 className={cn("truncate px-1.5 text-sm font-semibold", twoRows && "@max-2xl/main:min-w-0 @max-2xl/main:flex-1")}>{title}</h1>}
      {twoRows && <span aria-hidden className="order-1 hidden h-2 basis-full @max-2xl/main:block" />}
      <div className={cn("flex min-w-0 flex-1 items-center gap-1", twoRows && secondRow)}>{children}</div>
      {actions && <div className={cn("flex shrink-0 items-center gap-0.5", twoRows && "@max-2xl/main:contents")}>{actions}</div>}
    </header>
  );
}
