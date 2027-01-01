import { ChevronDown, ExternalLink } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Collapse } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CardAlertSource } from "@/data/cardAlerts";
import { hangulIncludes } from "@/lib/hangul";
import { cn } from "@/lib/utils";
import { KNOWN_APPS } from "./alerts";

type Status = Awaited<ReturnType<CardAlertSource["status"]>>;

/** 설정 화면에 다녀오면 다시 읽는다. */
export function useAlertStatus(source: CardAlertSource | null) {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    if (!source) return;
    const read = () => {
      if (!document.hidden) source.status().then(setStatus, console.error);
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [source]);
  return [status, setStatus] as const;
}

export const isReady = (status: Status) => status.granted && status.packages.length > 0;

export function AlertSetupDialog(props: { source: CardAlertSource; status: Status; onChange: (status: Status) => void; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent>
        <DialogTitle>카드 알림 설정</DialogTitle>
        <DialogDescription>고른 앱의 결제 알림만 읽습니다. 알림 원문은 이 폰에만 있고 서버로 올라가지 않습니다.</DialogDescription>
        <AlertSetup {...props} />
      </DialogContent>
    </Dialog>
  );
}

export function AlertSetup({ source, status, onChange }: { source: CardAlertSource; status: Status; onChange: (status: Status) => void }) {
  const [apps, setApps] = useState<{ id: string; name: string }[]>();
  const [more, setMore] = useState(false);
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    source.apps().then(setApps, (e) => toast.error("앱 목록을 읽지 못했습니다.", { description: String(e) }));
  }, [source]);

  const choose = (id: string, on: boolean) => {
    const packages = on ? [...status.packages, id] : status.packages.filter((p) => p !== id);
    onChange({ ...status, packages });
    source.choose(packages).catch((e) => toast.error("저장하지 못했습니다.", { description: String(e) }));
  };
  const listed = (apps ?? []).sort((a, b) => a.name.localeCompare(b.name));
  const main = listed.filter((a) => a.id in KNOWN_APPS || status.packages.includes(a.id));
  const others = listed.filter((a) => !main.includes(a) && hangulIncludes(a.name, query.trim()));
  const row = (app: { id: string; name: string }) => (
    <li key={app.id}>
      <label className="flex min-h-9 items-center gap-3 py-1 text-sm touch:min-h-11">
        <Checkbox checked={status.packages.includes(app.id)} onCheckedChange={(v) => choose(app.id, v === true)} />
        <span className="min-w-0 flex-1 truncate">{app.name}</span>
      </label>
    </li>
  );

  return (
    <ol className="flex min-w-0 flex-col gap-5">
      <Step number={1} title="결제 알림을 보내는 앱 고르기" done={status.packages.length > 0}>
        {apps && main.length === 0 && <p className="text-sm text-muted-foreground">아는 카드사 앱이 없습니다. 아래에서 골라 주세요.</p>}
        <ul>{main.map(row)}</ul>
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex h-9 items-center gap-1 self-start text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
          다른 앱 <ChevronDown className={cn("size-4 transition-transform", more && "rotate-180")} />
        </button>
        <Collapse open={more}>
          <Input type="search" aria-label="앱 이름 검색" placeholder="앱 이름 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="mt-1 max-h-56 overflow-y-auto">{others.map(row)}</ul>
        </Collapse>
      </Step>
      <Step number={2} title="알림 읽기 허용하기" done={status.granted}>
        {status.granted ? (
          <p className="text-sm text-muted-foreground">허용했습니다. 이제 앱이 꺼져 있어도 결제 알림이 모입니다.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">폰 설정에서 Dovle의 스위치를 켜 주세요.</p>
            <Button size="sm" className="self-start" onClick={() => void source.openSettings()}>
              <ExternalLink /> 설정 열기
            </Button>
            <button type="button" aria-expanded={help} onClick={() => setHelp(!help)} className="flex h-9 items-center gap-1 self-start text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
              "제한된 설정"이라고 나오면 <ChevronDown className={cn("size-4 transition-transform", help && "rotate-180")} />
            </button>
            <Collapse open={help}>
              <p className="text-sm text-muted-foreground">스토어 밖에서 설치한 앱에 나오는 안내입니다. 앱 정보 화면의 오른쪽 위 점 세 개를 누르고 "제한된 설정 허용"을 고른 뒤 위의 설정을 다시 여세요.</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => void source.openAppInfo()}>
                <ExternalLink /> 앱 정보 열기
              </Button>
            </Collapse>
          </>
        )}
      </Step>
    </ol>
  );
}

function Step({ number, title, done, children }: { number: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <li className="flex min-w-0 gap-3">
      <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold", done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{done ? "✓" : number}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 className="text-sm leading-6 font-medium">{title}</h3>
        {children}
      </div>
    </li>
  );
}
