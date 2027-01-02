import { ChevronLeft, Settings as SettingsIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useLayout } from "@/lib/screen";
import { cn } from "@/lib/utils";
import { SidebarItem } from "../Sidebar";
import { useSettingsSections } from "./sections";

/** 사이드바 맨 아래의 "설정"과 그 창. 넓으면 목록과 내용을 나란히, 폰에서는 목록에서 고른 것만 보인다. */
export function Settings() {
  const sections = useSettingsSections();
  const noticed = sections.find((s) => s.notice);
  const phone = useLayout() === "phone";
  const [open, setOpen] = useState(false);
  /** 직접 고르기 전에는 넓은 화면에만 보이는 첫 항목. 창을 연 뒤에 알림이 생겨도 보던 것이 바뀌지 않게 열 때 정한다. */
  const [first, setFirst] = useState("");
  const [chosen, setChosen] = useState<string>();
  const shown = sections.find((s) => s.id === (chosen ?? first)) ?? sections[0];

  return (
    <>
      <SidebarItem
        className="text-muted-foreground"
        aria-label={noticed?.notice ? `설정: ${noticed.notice.text}` : "설정"}
        onClick={() => {
          setFirst((noticed ?? sections[0]).id);
          setChosen(undefined);
          setOpen(true);
        }}
      >
        <SettingsIcon /> 설정
        {noticed?.notice && (
          <span className={cn("ml-auto flex min-w-0 items-center gap-1.5 text-xs font-medium", noticed.notice.problem ? "text-destructive" : "text-primary")}>
            <span className="truncate">{noticed.notice.text}</span>
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
          </span>
        )}
      </SidebarItem>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="flex max-w-3xl flex-col gap-0 overflow-hidden p-0 md:h-[min(36rem,calc(100dvh-2rem))] md:flex-row"
          // 폰에서는 Esc와 뒤로 가기가 항목에서 목록으로 먼저 돌아간다.
          onEscapeKeyDown={(e) => {
            if (!chosen || !phone) return;
            e.preventDefault();
            setChosen(undefined);
          }}
        >
          <nav aria-label="설정 항목" className={cn("flex min-h-0 flex-col gap-0.5 overflow-y-auto p-3 md:w-52 md:shrink-0 md:border-r md:bg-sidebar", chosen && "max-md:hidden")}>
            <DialogTitle className="px-2 pt-1.5 pb-2.5">설정</DialogTitle>
            {sections.map(({ id, label, icon: Icon, status, notice }) => (
              <button
                key={id}
                type="button"
                aria-label={`${label}: ${status}`}
                aria-current={id === shown.id ? "true" : undefined}
                onClick={() => setChosen(id)}
                className={cn(
                  "flex shrink-0 items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring touch:py-2.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
                  id === shown.id && "md:bg-sidebar-accent md:font-medium md:[&_svg]:text-primary",
                )}
              >
                <Icon />
                <span className="min-w-0">
                  <span className="block">{label}</span>
                  <span className={cn("block truncate text-xs font-normal text-muted-foreground", notice && "font-medium text-primary", notice?.problem && "text-destructive")}>{status}</span>
                </span>
              </button>
            ))}
          </nav>
          <div key={shown.id} role="region" aria-label={shown.label} className={cn("@container min-h-0 min-w-0 flex-1 overflow-y-auto p-5", !chosen && "max-md:hidden")}>
            <Button variant="ghost" size="sm" className="-mt-2 mb-2 -ml-2 text-muted-foreground md:hidden" onClick={() => setChosen(undefined)}>
              <ChevronLeft /> 설정
            </Button>
            <div className="animate-page">{shown.panel}</div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
