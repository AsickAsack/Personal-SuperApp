import { Lock, LockKeyhole, LockOpen } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/app/PageHeader";
import { PasswordDialog } from "@/components/lock/PasswordDialog";
import { UnlockForm } from "@/components/lock/UnlockForm";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { createLock, lockHint, opensLock } from "@/data/lock";
import { stableId } from "./autopost";
import { useLedger } from "./store";

/** 자산 비밀번호를 풀기 전까지 가려 두는 자리. 자산 화면과 요약의 순자산 칸이 같이 쓴다. */
export function AssetUnlock({ autoFocus = false, className }: { autoFocus?: boolean; className?: string }) {
  const { data, setOpenedLock } = useLedger();
  const stored = data.lock[0]?.stored ?? "";
  return (
    <UnlockForm
      autoFocus={autoFocus}
      className={className}
      hint={stored && lockHint(stored)}
      onUnlock={async (secret) => {
        const ok = await opensLock(stored, secret);
        if (ok) setOpenedLock(stored);
        return ok;
      }}
    >
      <LockKeyhole aria-hidden className="size-7 text-muted-foreground" />
      <p className="text-center text-sm text-muted-foreground">비밀번호를 넣으면 앱을 끌 때까지 보입니다.</p>
    </UnlockForm>
  );
}

export function AssetLockScreen() {
  return (
    <>
      <PageHeader title="자산" />
      <AssetUnlock autoFocus className="m-auto animate-page pb-24" />
    </>
  );
}

/** 자산 화면의 비밀번호 단추. 풀려 있을 때만 보이므로 바꾸거나 없앨 때 다시 묻지 않는다. */
export function AssetLockMenu() {
  const { data, save, setOpenedLock } = useLedger();
  const [setting, setSetting] = useState(false);
  const has = (data.lock[0]?.stored ?? "") !== "";
  const write = async (stored: string) => {
    if (!(await save("lock", { id: await stableId("lock"), stored }))) throw new Error("비밀번호를 저장하지 못했습니다.");
  };
  return (
    <>
      {has ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm">
              <LockOpen /> 비밀번호
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setOpenedLock("")}>지금 잠그기</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setSetting(true)}>비밀번호 바꾸기</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => write("").then(() => toast("자산 비밀번호를 없앴습니다."), () => undefined)}>비밀번호 없애기</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setSetting(true)}>
          <Lock /> 비밀번호 걸기
        </Button>
      )}
      <PasswordDialog
        open={setting}
        changing={has}
        description="자산 화면, 요약의 순자산, 사이드바의 통장 잔액을 가립니다. 한 번 풀면 앱을 끌 때까지 열려 있고, 동기화하는 다른 기기에도 같은 비밀번호가 걸립니다."
        onSave={async (password, hint) => {
          const { stored, recoveryCode } = await createLock(password, hint);
          // 먼저 풀어 두어야 저장하는 순간 이 창이 잠긴 화면으로 바뀌지 않는다.
          setOpenedLock(stored);
          await write(stored);
          return recoveryCode;
        }}
        onLock={() => setOpenedLock("")}
        onClose={() => setSetting(false)}
      />
    </>
  );
}
