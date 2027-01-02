import { ArchiveRestore, ArrowDownToLine, Info, MonitorPlay, Palette, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { formatWhen } from "@/lib/formatWhen";
import { BackupPanel } from "../backup/BackupPanel";
import { useLastBackup } from "../backup/lastBackup";
import { useApp } from "../context";
import { useStartScreen } from "../router";
import { PHASES } from "../sync/phases";
import { SyncPanel } from "../sync/SyncPanel";
import { useSync } from "../sync/useSync";
import { ThemePanel } from "../theme/ThemePanel";
import { UpdatePanel } from "../update/UpdatePanel";
import { useUpdates } from "../update/useUpdates";
import { START_SCREENS, StartScreenPanel } from "./StartScreenPanel";

export interface SettingsSection {
  id: string;
  label: string;
  icon: LucideIcon;
  /** 목록에서 이름 아래에 보이는 지금 상태 */
  status: string;
  /** 창을 열지 않아도 알아야 할 것. 사이드바의 "설정"에 표시하고, 창을 열면 이 항목부터 보인다. */
  notice?: { text: string; problem?: boolean };
  /** 내용만 그린다. 제목은 <PanelHeader>로 단다. */
  panel: ReactNode;
}

/** 설정 창의 항목. 새 설정은 여기에 하나 더한다. notice가 여럿이면 앞의 것을 알린다. */
export function useSettingsSections(): SettingsSection[] {
  const { character } = useApp().appearance;
  const phase = PHASES[useSync().status.phase];
  const start = useStartScreen();
  const lastBackup = useLastBackup();
  const update = useUpdates();
  const available = update?.state.available;

  return [
    { id: "sync", label: "동기화", icon: phase.icon, status: phase.label, notice: phase.problem ? { text: phase.label, problem: true } : undefined, panel: <SyncPanel /> },
    { id: "theme", label: "테마", icon: Palette, status: character ? character.name || "이름 없음" : "기본", panel: <ThemePanel /> },
    { id: "start", label: "시작 화면", icon: MonitorPlay, status: START_SCREENS.find((s) => s.id === start)!.label, panel: <StartScreenPanel /> },
    { id: "backup", label: "백업", icon: ArchiveRestore, status: lastBackup ? formatWhen(lastBackup) : "만든 적 없음", panel: <BackupPanel /> },
    // 업데이트할 수 없는 곳(브라우저)에서는 보이지 않는다.
    ...(update
      ? [{
          id: "update",
          label: "업데이트",
          icon: available ? ArrowDownToLine : Info,
          status: available ? `새 버전 ${available.version}` : `버전 ${update.state.current ?? ""}`,
          notice: available && { text: "새 버전" },
          panel: <UpdatePanel {...update} />,
        }]
      : []),
  ];
}
