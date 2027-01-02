import { ArrowDownToLine, Info } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { finishWork } from "../closing";
import { useRepos } from "../context";
import { SidebarItem } from "../Sidebar";
import { parseNotes } from "./notes";
import { createUpdater } from "./updater";
import { createUpdates, type Updates } from "./updates";

const FIRST_CHECK = 5_000;
const INTERVAL = 6 * 60 * 60 * 1000;

/** 사이드바 아래의 버전 표시. 새 버전이 있으면 눈에 띄게 바뀐다. 업데이트할 수 없는 곳에서는 아무것도 그리지 않는다. */
export function UpdateItem() {
  const repos = useRepos();
  const [updates] = useState(() => {
    const updater = createUpdater();
    return updater && createUpdates(updater, () => finishWork(repos));
  });
  return updates && <Item updates={updates} />;
}

function Item({ updates }: { updates: Updates }) {
  const { current, available } = useSyncExternalStore(updates.subscribe, updates.getState);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => void updates.check({ quiet: true });
    const first = window.setTimeout(check, FIRST_CHECK);
    const timer = window.setInterval(check, INTERVAL);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [updates]);

  return (
    <>
      {available ? (
        <SidebarItem className="font-medium text-primary" onClick={() => setOpen(true)}>
          <ArrowDownToLine /> 새 버전 {available.version}
        </SidebarItem>
      ) : (
        <SidebarItem
          className="text-muted-foreground"
          onClick={() => {
            setOpen(true);
            void updates.check();
          }}
        >
          <Info /> 버전 {current}
        </SidebarItem>
      )}
      <UpdateDialog updates={updates} open={open} onOpenChange={setOpen} />
    </>
  );
}

export function UpdateDialog({ updates, open, onOpenChange }: { updates: Updates; open: boolean; onOpenChange: (open: boolean) => void }) {
  const state = useSyncExternalStore(updates.subscribe, updates.getState);
  const { current, available, status } = state;
  const working = status === "downloading" || status === "installing";
  const failed = status === "failed" && state;
  const title = available ? `새 버전 ${available.version}` : status === "checking" ? "새 버전을 확인하는 중입니다" : failed ? "새 버전을 확인하지 못했습니다" : "최신 버전입니다";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>지금 버전은 {current}입니다.</DialogDescription>
        </DialogHeader>
        {available?.notes && <Notes text={available.notes} />}
        {available?.manual && <p className="text-sm leading-6 text-muted-foreground">브라우저가 APK를 받으면 알림을 눌러 설치하세요. 앱을 지우지 않고 그대로 설치하면 데이터가 남습니다.</p>}
        {working && (
          <div className="grid gap-2 text-sm text-muted-foreground">
            <ProgressBar value={status === "installing" ? 1 : state.status === "downloading" ? state.progress : undefined} />
            <p role="status">{status === "installing" ? "설치하고 다시 켭니다." : "받는 중입니다. 그동안 앱을 계속 써도 됩니다."}</p>
          </div>
        )}
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            {failed.step === "install" ? "업데이트하지 못했습니다. 지금 버전은 그대로 쓸 수 있습니다." : "인터넷 연결을 확인하고 다시 시도하세요."}
            <span className="mt-1 block text-xs text-muted-foreground select-text">{failed.message}</span>
          </p>
        )}
        <DialogFooter>
          {available ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                {working ? "숨기기" : "나중에"}
              </Button>
              <Button size="sm" disabled={working} onClick={() => void updates.install()}>
                {failed ? "다시 시도" : available.manual ? "새 버전 받기" : "업데이트하고 다시 켜기"}
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" disabled={status === "checking"} onClick={() => void updates.check()}>
              다시 확인
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Notes({ text }: { text: string }) {
  return (
    <div role="region" aria-label="바뀐 점" tabIndex={0} className="grid max-h-[50dvh] gap-4 overflow-y-auto rounded-lg bg-muted/50 px-4 py-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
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
