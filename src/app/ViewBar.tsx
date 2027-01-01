import { LayoutGrid, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useApp } from "./context";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useKeyboard, useLayout } from "@/lib/screen";
import { cn } from "@/lib/utils";

interface View {
  id: string;
  label: string;
  icon: LucideIcon;
}
/** 폰에서 바로 보이는 개수. 나머지는 "전체"를 눌러 고른다. */
const DIRECT = 4;
const item = "flex h-11 min-w-0 flex-auto items-center justify-center gap-1 rounded-md text-sm whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current]:font-medium aria-[current]:text-primary [&>svg]:size-4 [&>svg]:shrink-0";

/** name은 기능 이름. 사이드바가 닫혀 있는 폰과 펼친 폴드에서 보기를 바꾸는 줄. 한 손으로 닿게 화면 아래에 둔다. */
export function ViewBar({ name, views, view, onSelect }: { name: string; views: View[]; view: string; onSelect: (id: string) => void }) {
  const { sidebarOpen } = useApp();
  const layout = useLayout();
  const keyboard = useKeyboard();
  const [open, setOpen] = useState(false);
  if (keyboard || layout === "desktop" || (layout === "rail" && sidebarOpen)) return null;

  const direct = layout === "phone" ? views.slice(0, DIRECT) : views;
  const rest = views.slice(direct.length);
  const other = rest.find((v) => v.id === view);
  return (
    <nav aria-label={`${name} 보기`} className="order-last flex shrink-0 border-t px-1.5">
      {direct.map(({ id, label }) => (
        <button key={id} type="button" aria-current={view === id ? "page" : undefined} className={item} onClick={() => onSelect(id)}>
          {label}
        </button>
      ))}
      {rest.length > 0 && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger aria-label={`${name} 전체 메뉴`} aria-current={other ? "page" : undefined} className={item}>
            <LayoutGrid /> {other?.label ?? "전체"}
          </PopoverTrigger>
          <PopoverContent side="top" align="end" className="grid w-[calc(100vw-1rem)] max-w-md grid-cols-5 gap-1 p-2">
            {views.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={view === id ? "page" : undefined}
                className={cn(item, "h-16 flex-col gap-1.5 text-xs aria-[current]:bg-accent [&>svg]:size-5")}
                onClick={() => {
                  setOpen(false);
                  onSelect(id);
                }}
              >
                <Icon />
                {label}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </nav>
  );
}
