import { Check, History } from "lucide-react";
import { useState } from "react";
import { FEATURES } from "@/app/features";
import { getStartScreen, setStartScreen, type StartScreen } from "@/app/router";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** 고른 즉시 저장하므로 저장 단추가 없다. */
export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>설정</DialogTitle>
          <DialogDescription>이 기기에만 적용됩니다.</DialogDescription>
        </DialogHeader>
        <StartScreenSetting />
      </DialogContent>
    </Dialog>
  );
}

const START_SCREENS = [{ id: "last" as const, label: "마지막에 보던 화면", icon: History }, ...FEATURES];

function StartScreenSetting() {
  const [chosen, setChosen] = useState(getStartScreen);
  const choose = (id: StartScreen) => {
    setStartScreen(id);
    setChosen(id);
  };
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-medium">시작 화면</h3>
        <p className="text-sm text-muted-foreground">앱을 켜면 처음에 여는 화면입니다.</p>
      </div>
      <div role="group" aria-label="시작 화면" className="grid gap-px rounded-lg border p-1">
        {START_SCREENS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={chosen === id}
            onClick={() => choose(id)}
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
    </section>
  );
}
