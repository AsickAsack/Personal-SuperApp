import { Cloud, CloudAlert, CloudCheck, CloudOff, HardDrive, type LucideIcon } from "lucide-react";
import type { SyncPhase } from "@/data/sync/engine";

/** 동기화 상태마다 보이는 그림과 말. problem이면 사용자가 손대야 다시 맞춰진다. */
export const PHASES: Record<SyncPhase, { icon: LucideIcon; label: string; problem?: boolean }> = {
  local: { icon: HardDrive, label: "이 기기에만 저장" },
  syncing: { icon: Cloud, label: "동기화하는 중" },
  synced: { icon: CloudCheck, label: "동기화됨" },
  offline: { icon: CloudOff, label: "오프라인" },
  revoked: { icon: CloudAlert, label: "다시 연결 필요", problem: true },
  error: { icon: CloudAlert, label: "동기화 문제", problem: true },
};
