import { ChevronDown, ExternalLink } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Collapse } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CardAlertSource, CardAlertStatus as Status } from "@/data/cardAlerts";
import { hangulIncludes } from "@/lib/hangul";
import { cn } from "@/lib/utils";
import { KNOWN_APPS } from "./alerts";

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

const ALLOW = "adb shell cmd appops set com.junwoo314.superapp RECEIVE_SENSITIVE_NOTIFICATIONS allow";

/** 안드로이드 15부터는 인증번호가 들었다고 본 알림의 내용을 다른 앱에 주지 않는다. 결제 알림이 걸리면 여기에서 알린다. */
export function HiddenAlert({ source, status, onChange }: { source: CardAlertSource; status: Status; onChange: (status: Status) => void }) {
  const [help, setHelp] = useState(false);
  if (!status.hidden) return null;
  const { appName, at } = status.hidden;
  const time = new Date(at).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
  const dismiss = () => {
    onChange({ ...status, hidden: null });
    source.dismissHidden().catch(console.error);
  };
  const copy = () =>
    navigator.clipboard.writeText(ALLOW).then(
      () => toast("명령을 복사했습니다."),
      () => toast.error("복사하지 못했습니다."),
    );
  return (
    <section aria-label="가려진 알림" className="flex flex-col gap-2 rounded-lg border p-4 text-sm">
      <h2 className="font-medium">안드로이드가 {appName} 알림의 내용을 가렸습니다</h2>
      <p className="text-muted-foreground">{time}에 온 알림입니다. 인증번호가 들었다고 잘못 보면 결제 알림도 가립니다. 결제였다면 직접 적어 주세요.</p>
      <Collapse open={help}>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-muted-foreground">
          <li>폰 설정의 알림에서 "향상된 알림"을 찾아 끕니다. 답장 추천 같은 기능도 함께 꺼지고, 이 메뉴가 없는 폰도 있습니다.</li>
          <li>
            메뉴가 없으면 폰을 컴퓨터에 USB로 연결해 아래 명령을 한 번 실행합니다. Dovle에 인증번호 알림도 가리지 않고 전달되지만, 고른 앱의 결제 알림만 적습니다.
            <code className="mt-2 block rounded bg-muted p-2 text-xs break-all text-foreground">{ALLOW}</code>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => void copy()}>명령 복사</Button>
          </li>
          <li>알림 읽기를 껐다가 다시 켭니다.</li>
        </ol>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void source.openSettings()}>
          <ExternalLink /> 알림 읽기 설정 열기
        </Button>
      </Collapse>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" aria-expanded={help} onClick={() => setHelp(!help)}>가리지 않게 하기</Button>
        <Button variant="ghost" size="sm" onClick={dismiss}>닫기</Button>
      </div>
    </section>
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
