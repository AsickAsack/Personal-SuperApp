import { useEffect } from "react";
import { PanelHeader } from "../settings/PanelHeader";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { parseNotes } from "./notes";
import type { Updates, UpdateState } from "./updates";

/** 설정 창의 "업데이트". 아직 찾은 것이 없으면 열 때마다 새 버전을 확인한다. */
export function UpdatePanel({ updates, state }: { updates: Updates; state: UpdateState }) {
  useEffect(() => {
    if (!updates.getState().available) void updates.check();
  }, [updates]);
  const { current, available, status } = state;
  const working = status === "downloading" || status === "installing";
  const failed = status === "failed" && state;
  const title = available ? `새 버전 ${available.version}` : status === "checking" ? "새 버전을 확인하는 중입니다" : failed ? "새 버전을 확인하지 못했습니다" : "최신 버전입니다";

  return (
    <div className="grid gap-4">
      <PanelHeader title={title}>지금 버전은 {current}입니다.</PanelHeader>
      {available?.manual && <p className="text-sm leading-6 text-muted-foreground">브라우저가 APK를 받으면 알림을 눌러 설치하세요. 앱을 지우지 않고 그대로 설치하면 데이터가 남습니다.</p>}
      {working && (
        <div className="grid gap-2 text-sm text-muted-foreground">
          <ProgressBar value={status === "installing" ? 1 : state.status === "downloading" ? state.progress : undefined} />
          <p role="status">{status === "installing" ? "설치하고 다시 켭니다." : "받는 중입니다. 창을 닫고 앱을 계속 써도 됩니다."}</p>
        </div>
      )}
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {failed.step === "install" ? "업데이트하지 못했습니다. 지금 버전은 그대로 쓸 수 있습니다." : "인터넷 연결을 확인하고 다시 시도하세요."}
          <span className="mt-1 block text-xs text-muted-foreground select-text">{failed.message}</span>
        </p>
      )}
      {/* 바뀐 점이 길어도 바로 누를 수 있게 단추를 먼저 둔다. */}
      <div>
        {available ? (
          <Button size="sm" disabled={working} onClick={() => void updates.install()}>
            {failed ? "다시 시도" : available.manual ? "새 버전 받기" : "업데이트하고 다시 켜기"}
          </Button>
        ) : (
          <Button size="sm" variant="outline" disabled={status === "checking"} onClick={() => void updates.check()}>
            다시 확인
          </Button>
        )}
      </div>
      {available?.notes && <Notes text={available.notes} />}
    </div>
  );
}

function Notes({ text }: { text: string }) {
  return (
    <div role="region" aria-label="바뀐 점" className="grid gap-4 rounded-lg bg-muted/50 px-4 py-3.5 text-sm">
      {parseNotes(text).map(({ title, items }, i) => (
        <section key={i}>
          {title && <h3 className="font-semibold">{title}</h3>}
          {items.length > 0 && (
            <ul className={cn("grid list-disc gap-1 pl-4 leading-6 marker:text-muted-foreground", title && "mt-1")}>
              {items.map((item, j) => (
                <li key={j}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** value가 없으면 얼마나 남았는지 모르는 것으로 그린다. */
function ProgressBar({ value }: { value?: number }) {
  return (
    <div role="progressbar" aria-label="받는 중" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value === undefined ? undefined : Math.round(value * 100)} className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full bg-primary transition-[width]", value === undefined && "animate-pulse")} style={{ width: `${(value ?? 1) * 100}%` }} />
    </div>
  );
}
