import { LoaderCircle } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { SyncDevice } from "@/data/sync/api";
import { formatWhen } from "@/lib/formatWhen";
import { useSync } from "./useSync";

const MIN_PASSWORD = 10;

export function SyncDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { status } = useSync();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{status.phase === "local" || status.phase === "revoked" ? <Connect /> : <Connected />}</DialogContent>
    </Dialog>
  );
}

/** 실패하면 이유를 보여 주고, 도는 동안 두 번 누르지 못하게 한다. */
function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await task();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function deviceName() {
  const agent = navigator.userAgent;
  return /Android/.test(agent) ? "안드로이드" : /Windows/.test(agent) ? "윈도우" : /Mac/.test(agent) ? "맥" : "리눅스";
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs leading-5 text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Submit({ busy, error, children }: { busy: boolean; error: string; children: ReactNode }) {
  return (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="submit" disabled={busy}>
          {busy && <LoaderCircle className="animate-spin" />}
          {children}
        </Button>
      </DialogFooter>
    </>
  );
}

function Connect() {
  const { sync, status } = useSync();
  const { busy, error, run } = useTask();
  const [address, setAddress] = useState(status.server ?? "");
  const [found, setFound] = useState<{ server: string; ready: boolean }>();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [name, setName] = useState(deviceName);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (!found) {
        const { server, info } = await sync.check(address);
        setFound({ server, ready: info.ready });
        return;
      }
      if (found.ready) await sync.login(found.server, password, name);
      else {
        checkPassword(password, again);
        await sync.setup(found.server, code, password, name);
      }
      toast("서버에 연결했습니다.");
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>서버 연결</DialogTitle>
        <DialogDescription>
          {found
            ? found.ready
              ? "이미 쓰고 있는 서버입니다. 이 기기의 내용과 서버의 내용을 합칩니다."
              : "새 서버입니다. 이 기기의 내용을 모두 올립니다."
            : status.phase === "revoked"
              ? "서버에서 이 기기의 연결이 끊겼습니다. 다시 연결하면 그동안 고친 내용도 올라갑니다."
              : "지금은 이 기기에만 저장합니다. 내 서버를 연결하면 여러 기기에서 같은 내용을 봅니다. 연결하지 않고 계속 써도 됩니다."}
        </DialogDescription>
      </DialogHeader>
      {!found ? (
        <Field label="서버 주소">
          <Input autoFocus required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="https://sync.example.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </Field>
      ) : (
        <>
          <p className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-sm">
            <span className="truncate">{found.server}</span>
            <Button type="button" variant="ghost" size="xs" disabled={busy} onClick={() => setFound(undefined)}>
              바꾸기
            </Button>
          </p>
          {!found.ready && (
            <Field label="처음 설정 코드" hint="서버를 켰을 때 서버 기록(로그)에 나온 12글자입니다.">
              <Input autoFocus required value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
            </Field>
          )}
          <Field label="동기화 암호" hint={found.ready ? undefined : `${MIN_PASSWORD}자 이상. 다른 기기를 연결할 때 씁니다. 서버는 이 암호를 모르므로, 암호를 잊고 연결된 기기도 모두 잃으면 서버의 내용을 열 수 없습니다.`}>
            <Input autoFocus={found.ready} required type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
          </Field>
          {!found.ready && (
            <Field label="동기화 암호 확인">
              <Input required type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="off" />
            </Field>
          )}
          <Field label="이 기기의 이름">
            <Input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </>
      )}
      <Submit busy={busy} error={error}>{found ? "연결" : "다음"}</Submit>
    </form>
  );
}

function checkPassword(password: string, again: string) {
  if (password.length < MIN_PASSWORD) throw new Error(`암호는 ${MIN_PASSWORD}자 이상이어야 합니다.`);
  if (password !== again) throw new Error("두 암호가 서로 다릅니다.");
}

function Connected() {
  const { sync, status } = useSync();
  const { busy, error, run } = useTask();
  const [view, setView] = useState<"main" | "password" | "disconnect">("main");

  if (view === "password") return <PasswordForm onDone={() => setView("main")} />;
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>동기화</DialogTitle>
        <DialogDescription className="truncate">{status.server}</DialogDescription>
      </DialogHeader>
      <div className="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2 text-sm">
        <span>
          {status.phase === "offline" ? "서버에 닿지 못했습니다. 계속 써도 되고, 닿으면 저절로 맞춥니다." : status.phase === "error" ? status.error : status.phase === "syncing" ? "맞추는 중입니다." : "모두 맞춰져 있습니다."}
          {status.syncedAt && <span className="block text-xs text-muted-foreground">마지막 동기화 {formatWhen(status.syncedAt)}</span>}
        </span>
        <Button variant="outline" size="sm" onClick={sync.syncNow}>
          지금 맞추기
        </Button>
      </div>
      <Devices />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {view === "disconnect" ? (
        <div className="grid gap-3 rounded-md border p-3 text-sm">
          연결을 끊으면 이 기기는 혼자 저장합니다. 지금까지의 내용은 이 기기와 서버에 그대로 남고, 언제든 다시 연결할 수 있습니다.
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setView("main")}>
              취소
            </Button>
            <Button variant="destructive" size="sm" disabled={busy} onClick={() => void run(sync.disconnect)}>
              연결 끊기
            </Button>
          </DialogFooter>
        </div>
      ) : (
        <DialogFooter>
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setView("disconnect")}>
            연결 끊기
          </Button>
          <Button variant="outline" size="sm" onClick={() => setView("password")}>
            암호 바꾸기
          </Button>
        </DialogFooter>
      )}
    </div>
  );
}

function Devices() {
  const { sync } = useSync();
  const [devices, setDevices] = useState<SyncDevice[]>();
  const { busy, error, run } = useTask();
  useEffect(() => {
    let live = true;
    sync.devices().then((list) => live && setDevices(list), () => live && setDevices(undefined));
    return () => void (live = false);
  }, [sync]);
  if (!devices) return null;
  return (
    <section aria-label="연결된 기기" className="grid gap-1 text-sm">
      <h3 className="text-xs font-medium text-muted-foreground">연결된 기기</h3>
      {devices.map((d) => (
        <div key={d.id} className="flex h-9 items-center justify-between gap-3">
          <span className="truncate">{d.name}</span>
          {d.current ? (
            <span className="text-xs text-muted-foreground">이 기기</span>
          ) : (
            <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              {formatWhen(d.lastSeenAt)}
              <Button variant="ghost" size="xs" disabled={busy} onClick={() => void run(async () => {
                await sync.removeDevice(d.id);
                setDevices(await sync.devices());
              })}>
                빼기
              </Button>
            </span>
          )}
        </div>
      ))}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </section>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const { sync } = useSync();
  const { busy, error, run } = useTask();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const done = await run(async () => {
      checkPassword(password, again);
      await sync.changePassword(password);
    });
    if (!done) return;
    toast("동기화 암호를 바꿨습니다.");
    onDone();
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>동기화 암호 바꾸기</DialogTitle>
        <DialogDescription>예전 암호를 몰라도 됩니다. 이미 연결된 기기는 그대로 쓰고, 다음에 연결하는 기기부터 새 암호를 넣습니다.</DialogDescription>
      </DialogHeader>
      <Field label="새 암호" hint={`${MIN_PASSWORD}자 이상`}>
        <Input autoFocus required type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
      </Field>
      <Field label="새 암호 확인">
        <Input required type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="off" />
      </Field>
      <Submit busy={busy} error={error}>바꾸기</Submit>
    </form>
  );
}
