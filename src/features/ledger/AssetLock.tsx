import { Lock, LockKeyhole, LockOpen, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/app/PageHeader";
import { PasswordDialog } from "@/components/lock/PasswordDialog";
import { UnlockForm } from "@/components/lock/UnlockForm";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { createLock, lockHint, opensLock } from "@/data/lock";
import { cn } from "@/lib/utils";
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

function useAssetLock() {
  const { data, save } = useLedger();
  const write = async (stored: string) => {
    if (!(await save("lock", { id: await stableId("lock"), stored }))) throw new Error("비밀번호를 저장하지 못했습니다.");
  };
  return { has: (data.lock[0]?.stored ?? "") !== "", write };
}

function AssetPasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { setOpenedLock } = useLedger();
  const { has, write } = useAssetLock();
  return (
    <PasswordDialog
      open={open}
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
      onClose={onClose}
    />
  );
}

/** 자산 화면의 비밀번호 단추. 풀려 있을 때만 보이므로 바꾸거나 없앨 때 다시 묻지 않는다. */
export function AssetLockMenu() {
  const { setOpenedLock } = useLedger();
  const { has, write } = useAssetLock();
  const [setting, setSetting] = useState(false);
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
        <Button variant="outline" size="sm" onClick={() => setSetting(true)}>
          <Lock /> 비밀번호 걸기
        </Button>
      )}
      <AssetPasswordDialog open={setting} onClose={() => setSetting(false)} />
    </>
  );
}

const DISMISSED = "ledger-lock-offer-dismissed";

/** 비밀번호를 아직 걸지 않았을 때, 금액 바로 옆에서 가릴 수 있다고 알린다. 닫으면 이 기기에서는 다시 나오지 않는다. */
export function AssetLockOffer({ className }: { className?: string }) {
  const { has } = useAssetLock();
  const [setting, setSetting] = useState(false);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED) !== null);
  return (
    <>
      {!has && !dismissed && (
        <div className={cn("flex items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/5 py-2 pr-1.5 pl-3 text-sm", className)}>
          <LockKeyhole aria-hidden className="size-4 shrink-0 text-primary" />
          <p className="min-w-0 flex-1">비밀번호를 걸면 자산 금액을 가립니다.</p>
          <Button size="sm" onClick={() => setSetting(true)}>
            가리기
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label="비밀번호 안내 닫기"
            onClick={() => {
              localStorage.setItem(DISMISSED, "1");
              setDismissed(true);
            }}
          >
            <X />
          </Button>
        </div>
      )}
      {/* 걸고 나면 안내는 사라져도 복구 코드를 보여 주는 창은 남아야 한다. */}
      <AssetPasswordDialog open={setting} onClose={() => setSetting(false)} />
    </>
  );
}
