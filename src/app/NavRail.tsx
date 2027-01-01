import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "./context";
import { FEATURES } from "./features";
import { hrefFor, useRoute } from "./router";

const item = "flex w-full flex-col items-center gap-1 rounded-lg py-2 text-[0.6875rem] text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5";

/** 펼친 폴드와 태블릿에서 사이드바를 접었을 때 왼쪽에 남는 좁은 메뉴. 사이드바를 펴면 그 안의 메뉴가 대신한다. */
export function NavRail({ onSearch }: { onSearch: () => void }) {
  const { sidebarOpen } = useApp();
  const { feature } = useRoute();
  if (sidebarOpen) return null;
  return (
    <nav aria-label="주 메뉴" className="hidden w-16 shrink-0 animate-fade flex-col gap-1 overflow-y-auto border-r border-sidebar-border bg-sidebar px-1.5 py-2 rail:flex">
      {FEATURES.map(({ id, label, icon: Icon, Badge }) => (
        <a key={id} href={hrefFor(id)} draggable={false} aria-current={feature === id ? "page" : undefined} className={cn(item, feature === id && "bg-sidebar-accent font-medium text-primary")}>
          <span className="relative">
            <Icon />
            {Badge && <Badge />}
          </span>
          {label}
        </a>
      ))}
      <button type="button" className={cn(item, "mt-auto")} onClick={onSearch}>
        <Search />
        검색
      </button>
    </nav>
  );
}
