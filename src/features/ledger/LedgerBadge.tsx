import { ChevronRight } from "lucide-react";
import { navigate } from "@/app/router";
import { useWaitingCount } from "./useAlertItems";

/** 요약에서 확인할 결제 알림으로 가는 줄. 없으면 아무것도 그리지 않는다. */
export function WaitingAlerts() {
  const count = useWaitingCount();
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={() => navigate("ledger", "review")}
      className="flex min-h-11 items-center justify-between rounded-xl border border-primary/40 bg-primary/5 px-4 py-2.5 text-sm font-medium outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
    >
      카드 결제 {count}건을 확인해 주세요
      <ChevronRight className="size-4 text-muted-foreground" />
    </button>
  );
}

/** 확인할 결제 알림의 수. 주 메뉴의 가계부 아이콘 위에 얹는다. */
export function LedgerBadge() {
  const count = useWaitingCount();
  if (count === 0) return null;
  return (
    <span className="absolute -top-1.5 left-1/2 ml-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.625rem] leading-none font-semibold text-primary-foreground tabular-nums">
      <span className="sr-only">확인할 내역</span>
      {count > 99 ? "99+" : count}
    </span>
  );
}
