import { useWaitingCount } from "./useAlertItems";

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
