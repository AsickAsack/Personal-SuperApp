import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { finishWork } from "@/app/closing";
import { useRepos } from "@/app/context";
import { PanelHeader } from "@/app/settings/PanelHeader";
import { useSync } from "@/app/sync/useSync";
import { addCharacters, savedCharacters } from "@/app/theme/useAppearance";
import { Field } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { WrongPassword, type BackupContent, type Count, type OpenedBackup, type RestoreMode } from "@/data/backup";
import { backupFiles } from "@/data/backup/device";
import type { BackupReader } from "@/data/backup/stream";
import { today } from "@/lib/dates";
import { formatWhen } from "@/lib/formatWhen";
import { cn } from "@/lib/utils";
import { rememberBackup } from "./lastBackup";
import { reloadWith } from "./reload";

const MIN_PASSWORD = 4;
/** 테마 목록은 DB가 아니라 이 기기의 설정에 있어 따로 담는다. */
const settings = () => ({ characters: savedCharacters() });
const fileName = (prefix: string) => `${prefix} ${today()} ${new Date().toTimeString().slice(0, 5).replace(":", "")}.dovle`;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** 진행 중인 일. 그동안 다른 것을 고치지 못하게 창으로 가린다. */
interface Work {
  title: string;
  done?: number;
  total?: number;
}

/** 설정 창의 "백업". */
export function BackupPanel() {
  const [work, setWork] = useState<Work>();
  const [restoring, setRestoring] = useState(false);
  return (
    <div className="grid gap-5">
      <PanelHeader title="백업" />
      {/* 되살릴 파일을 고른 뒤에는 고르는 것만 보여 준다. 적던 비밀번호는 남긴다. */}
      <div hidden={restoring}>
        <Create setWork={setWork} />
      </div>
      <Restore setWork={setWork} onActive={setRestoring} />
      <Dialog open={!!work}>
        <DialogContent showCloseButton={false} className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LoaderCircle className="size-4 animate-spin" /> {work?.title}
            </DialogTitle>
            <DialogDescription>{work?.total ? `사진 ${work.done}/${work.total}. ` : ""}끝날 때까지 앱을 켜 두세요.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type SetWork = (work: Work | undefined) => void;
const progress = (setWork: SetWork, title: string) => (done: number, total: number) => setWork({ title, done, total });

function Create({ setWork }: { setWork: SetWork }) {
  const repos = useRepos();
  const [locked, setLocked] = useState(true);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (locked && password.length < MIN_PASSWORD) return setError(`비밀번호는 ${MIN_PASSWORD}자 이상이어야 합니다.`);
    if (locked && password !== again) return setError("두 비밀번호가 서로 다릅니다.");
    try {
      const writer = await backupFiles.create(fileName("Dovle 백업"));
      if (!writer) return;
      const title = "백업하는 중입니다";
      setWork({ title });
      await finishWork(repos);
      const { missing } = await repos.backups.create(writer, { password: locked ? password : undefined, settings: settings(), onProgress: progress(setWork, title) });
      rememberBackup();
      setPassword("");
      setAgain("");
      if (missing) toast.warning("백업했지만 담지 못한 사진이 있습니다.", { description: `사진 ${missing}장의 내용이 이 기기에 없습니다. 서버에 연결된 상태에서 다시 백업해 보세요.`, duration: 10_000 });
      else toast("백업 파일을 만들었습니다.");
    } catch (e) {
      setError(`백업하지 못했습니다. ${message(e)}`);
    } finally {
      setWork(undefined);
    }
  };

  return (
    <form aria-label="파일로 백업" onSubmit={(e) => void submit(e)} className="grid gap-3">
      <Heading title="파일로 백업">
        메모, 일정, 프로젝트, 가계부, 리뷰, 사진을 모든 공간에서 모아 파일 하나에 담습니다.
      </Heading>
      <label className="flex items-center justify-between gap-3 text-sm touch:min-h-10">
        백업 파일에 비밀번호 걸기
        <Switch checked={locked} onCheckedChange={setLocked} />
      </label>
      {locked ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="비밀번호" htmlFor="backup-password">
              <Input id="backup-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="한 번 더" htmlFor="backup-again">
              <Input id="backup-again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">비밀번호를 잊으면 이 파일은 아무도 열 수 없습니다.</p>
        </>
      ) : (
        <p className="text-xs text-destructive">파일을 가진 사람은 누구나 내용을 볼 수 있습니다. 앱에서 잠근 메모와 자산도 그대로 담깁니다.</p>
      )}
      <Problem text={error} />
      <Button type="submit" size="sm" className="justify-self-start">
        백업 파일 만들기
      </Button>
    </form>
  );
}

function Restore({ setWork, onActive }: { setWork: SetWork; onActive: (active: boolean) => void }) {
  const { backups } = useRepos();
  const [opened, setOpened] = useState<OpenedBackup>();
  const [content, setContent] = useState<BackupContent>();
  const [error, setError] = useState("");
  const reader = useRef<BackupReader>(undefined);
  const close = () => {
    void reader.current?.close().catch(() => {});
    reader.current = undefined;
    setOpened(undefined);
    setContent(undefined);
  };
  const active = !!opened;
  useEffect(() => onActive(active), [active, onActive]);
  // 되살리는 중에는 창이 가려져 있어 이 화면이 사라지지 않는다.
  useEffect(() => () => void reader.current?.close().catch(() => {}), []);

  const fail = (e: unknown) => {
    close();
    setError(message(e));
  };
  const pick = async () => {
    setError("");
    try {
      const picked = await backupFiles.open();
      if (!picked) return;
      close();
      reader.current = picked;
      const backup = await backups.open(picked);
      setOpened(backup);
      if (!backup.needsPassword) setContent(await backup.read());
    } catch (e) {
      fail(e);
    }
  };

  return (
    <section aria-label="백업 되살리기" className={cn("grid gap-3", !active && "border-t pt-5")}>
      <Heading title="백업 되살리기">
        {opened ? `${formatWhen(opened.createdAt)}에 만든 백업입니다.` : "백업 파일을 고르면 무엇이 바뀌는지 먼저 보여 줍니다."}
      </Heading>
      {opened && content ? (
        <Choose content={content} setWork={setWork} onFail={fail} onCancel={close} />
      ) : opened?.needsPassword ? (
        <Unlock opened={opened} onOpen={setContent} onFail={fail} onCancel={close} />
      ) : (
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => void pick()}>
          백업 파일 고르기
        </Button>
      )}
      <Problem text={error} />
    </section>
  );
}

function Unlock({ opened, onOpen, onFail, onCancel }: { opened: OpenedBackup; onOpen: (content: BackupContent) => void; onFail: (error: unknown) => void; onCancel: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setWrong("");
    try {
      onOpen(await opened.read(password));
    } catch (error) {
      if (!(error instanceof WrongPassword)) return onFail(error);
      setWrong(error.message);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="grid gap-3">
      <Field label="백업 파일의 비밀번호" htmlFor="restore-password">
        <Input id="restore-password" type="password" autoFocus autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Problem text={wrong} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || !password}>
          {busy && <LoaderCircle className="animate-spin" />} 열기
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          취소
        </Button>
      </div>
    </form>
  );
}

const MODES = [
  { id: "fill" as const, label: "없어진 것만 채우기", hint: "지금 내용은 그대로 두고, 이 기기에 없거나 백업한 뒤에 지운 것을 되살립니다." },
  { id: "revert" as const, label: "백업한 때로 되돌리기", hint: "백업한 뒤에 만든 것은 지우고, 고친 것은 예전 내용으로 바꿉니다. 먼저 지금 내용을 다른 파일에 저장합니다." },
];

function Choose({ content, setWork, onFail, onCancel }: { content: BackupContent; setWork: SetWork; onFail: (error: unknown) => void; onCancel: () => void }) {
  const repos = useRepos();
  const { status } = useSync();
  const [mode, setMode] = useState<RestoreMode>("fill");
  const [counts, setCounts] = useState<Map<string, Count>>();
  const [note, setNote] = useState("");
  const failed = useRef(onFail);
  failed.current = onFail;
  useEffect(() => {
    let live = true;
    setCounts(undefined);
    content.preview(mode).then((c) => live && setCounts(c), (e: unknown) => live && failed.current(e));
    return () => void (live = false);
  }, [content, mode]);

  const restore = async () => {
    setNote("");
    try {
      await finishWork(repos);
      if (mode === "revert") {
        const writer = await backupFiles.create(fileName("Dovle 되돌리기 전"));
        if (!writer) return setNote("지금 내용을 저장하지 않아 되돌리지 않았습니다.");
        const title = "지금 내용을 저장하는 중입니다";
        setWork({ title });
        await content.saveCurrent(writer, settings(), progress(setWork, title));
      }
      const title = "되살리는 중입니다";
      setWork({ title });
      await content.restore(mode, progress(setWork, title));
      addCharacters((content.settings as Partial<ReturnType<typeof settings>> | undefined)?.characters);
      // 열려 있던 화면은 예전 내용을 들고 있다.
      reloadWith("백업을 되살렸습니다.");
    } catch (e) {
      setWork(undefined);
      onFail(new Error(`되살리지 못했습니다. 지금 내용은 그대로입니다. ${message(e)}`));
    }
  };

  const lines = counts && summarize(counts, mode);
  return (
    <div className="grid gap-3">
      <div role="radiogroup" aria-label="되살리는 방법" className="grid gap-2">
        {MODES.map(({ id, label, hint }) => (
          <label key={id} className={cn("flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring", mode === id ? "border-primary bg-accent" : "hover:bg-accent/50")}>
            <input type="radio" name="restore-mode" className="mt-0.5 size-4 shrink-0 accent-primary" checked={mode === id} onChange={() => setMode(id)} />
            <span>
              <span className="font-medium">{label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      <div role="status" className="grid gap-1 rounded-lg bg-muted px-3 py-2 text-sm">
        {!lines ? "바뀔 것을 세는 중입니다." : lines.length ? lines.map((line) => <p key={line.label}><b className="font-medium">{line.label}</b> {line.text}</p>) : "바뀌는 것이 없습니다. 모두 이 기기에 있습니다."}
      </div>
      {status.phase !== "local" && <p className="text-xs text-muted-foreground">서버에 연결된 다른 기기의 내용도 함께 바뀝니다.</p>}
      <Problem text={note} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={mode === "revert" ? "destructive" : "default"} disabled={!lines?.length} onClick={() => void restore()}>
          {mode === "revert" ? "지금 내용을 저장하고 되돌리기" : "채우기"}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          취소
        </Button>
      </div>
    </div>
  );
}

/** 사람이 세는 것만 이름을 붙이고, 딸린 기록은 "그 밖의 기록"으로 묶는다. */
const NAMES: Record<string, string> = { notes: "메모", events: "일정", project_items: "작업", ledger_transactions: "가계부 내역", food_visits: "맛집 기록", reviews: "리뷰", files: "사진" };
function summarize(counts: Map<string, Count>, mode: RestoreMode) {
  const line = (label: string, pick: (count: Count) => number) => {
    const named = new Map<string, number>();
    for (const [table, count] of counts) {
      const n = pick(count);
      const name = NAMES[table] ?? "그 밖의 기록";
      if (n) named.set(name, (named.get(name) ?? 0) + n);
    }
    const order = [...Object.values(NAMES), "그 밖의 기록"];
    const text = [...named].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)).map(([name, n]) => `${name} ${n.toLocaleString("ko-KR")}`).join(", ");
    return text ? [{ label, text }] : [];
  };
  return [
    ...line("되살릴 것", (c) => c.added),
    ...line(mode === "fill" ? "백업이 더 새로운 것" : "예전 내용으로 바꿀 것", (c) => c.changed),
    ...line("지울 것", (c) => c.removed),
  ];
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

const Problem = ({ text }: { text: string }) => text && <p role="alert" className="text-sm text-destructive">{text}</p>;
