import { Check, History } from "lucide-react";
import { FEATURES } from "@/app/features";
import { setStartScreen, useStartScreen } from "@/app/router";
import { cn } from "@/lib/utils";
import { PanelHeader } from "./PanelHeader";

export const START_SCREENS = [{ id: "last" as const, label: "마지막에 보던 화면", icon: History }, ...FEATURES];

/** 고른 즉시 저장하므로 저장 단추가 없다. */
export function StartScreenPanel() {
  const chosen = useStartScreen();
  return (
    <div className="grid gap-4">
      <PanelHeader title="시작 화면">앱을 켜면 처음에 여는 화면입니다. 이 기기에만 적용됩니다.</PanelHeader>
      <div role="group" aria-label="시작 화면" className="grid gap-px rounded-lg border p-1">
        {START_SCREENS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={chosen === id}
            onClick={() => setStartScreen(id)}
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors outline-none touch:h-11 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
              chosen === id ? "bg-accent font-medium [&_svg]:text-primary" : "[&_svg]:text-muted-foreground",
            )}
          >
            <Icon />
            <span className="flex-1">{label}</span>
            {chosen === id && <Check />}
          </button>
        ))}
      </div>
    </div>
  );
}
