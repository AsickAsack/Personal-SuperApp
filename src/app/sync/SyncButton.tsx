import { Cloud, CloudAlert, CloudCheck, CloudOff, HardDrive, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { SyncPhase } from "@/data/sync/engine";
import { cn } from "@/lib/utils";
import { SidebarItem } from "../Sidebar";
import { SyncDialog } from "./SyncDialog";
import { useSync } from "./useSync";

const LABEL: Record<SyncPhase, [LucideIcon, string]> = {
  local: [HardDrive, "이 기기에만 저장"],
  syncing: [Cloud, "동기화하는 중"],
  synced: [CloudCheck, "동기화됨"],
  offline: [CloudOff, "오프라인"],
  revoked: [CloudAlert, "다시 연결 필요"],
  error: [CloudAlert, "동기화 문제"],
};

/** 사이드바 아래의 동기화 상태. 누르면 서버 연결 창이 열린다. */
export function SyncButton() {
  const { status } = useSync();
  const [open, setOpen] = useState(false);
  const [Icon, label] = LABEL[status.phase];
  const problem = status.phase === "revoked" || status.phase === "error";
  return (
    <>
      <SidebarItem className={cn("text-muted-foreground", problem && "text-destructive")} onClick={() => setOpen(true)}>
        <Icon /> {label}
      </SidebarItem>
      <SyncDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
