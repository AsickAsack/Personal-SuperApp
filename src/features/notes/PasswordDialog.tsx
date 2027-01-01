import { Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useRepos } from "@/app/context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { NoteSummary } from "@/data/notes";
import { noteTitle } from "./tree";

const MIN_LENGTH = 4;

/** 그룹 비밀번호를 정하고, 복구 코드를 한 번 보여 준다. */
export function PasswordDialog({ group, onClose }: { group?: NoteSummary; onClose: () => void }) {
  return (
    <Dialog open={group !== undefined} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">{group && <Body group={group} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function Body({ group, onClose }: { group: NoteSummary; onClose: () => void }) {
  const { notes } = useRepos();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [hint, setHint] = useState("");
  const [code, setCode] = useState<string>();
  const [saving, setSaving] = useState(false);

  if (code) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>복구 코드를 적어 두세요</DialogTitle>
          <DialogDescription>비밀번호를 잊었을 때 대신 넣는 코드입니다. 지금만 볼 수 있습니다.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between rounded-lg bg-muted py-2 pr-2 pl-4">
          <code aria-label="복구 코드" className="font-mono text-lg tracking-wider select-text">{code}</code>
          <Button variant="ghost" size="sm" onClick={() => void navigator.clipboard.writeText(code).then(() => toast("복구 코드를 복사했습니다."))}>
            <Copy /> 복사
          </Button>
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onClose}>
            적어 두었어요
          </Button>
          <Button
            size="sm"
            onClick={() => {
              notes.lock(group.id);
              onClose();
            }}
          >
            지금 잠그기
          </Button>
        </DialogFooter>
      </>
    );
  }

  const problem = password && password.length < MIN_LENGTH ? `${MIN_LENGTH}자 이상 넣어 주세요.` : again && again !== password ? "두 비밀번호가 다릅니다." : "";
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
          setCode(await notes.setPassword(group.id, password, hint));
        } finally {
          setSaving(false);
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>{group.hasLock ? "비밀번호 바꾸기" : "비밀번호 걸기"}</DialogTitle>
        <DialogDescription>
          잠그면 “{noteTitle(group)}” 안의 메모가 목록, 검색, 프로젝트에서 모두 가려집니다. 앱 화면에서 가리는 기능이며 저장 파일을 암호화하지는 않습니다.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="lock-password">새 비밀번호</Label>
        <Input id="lock-password" type="password" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="lock-again">한 번 더</Label>
        <Input id="lock-again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="lock-hint">힌트 (선택)</Label>
        <Input id="lock-hint" value={hint} onChange={(e) => setHint(e.target.value)} placeholder="잠긴 화면에 보입니다" />
      </div>
      <DialogFooter className="items-center">
        <p role="status" className="mr-auto text-xs text-destructive">{problem}</p>
        <Button type="submit" size="sm" disabled={saving || !password || password !== again || problem !== ""}>
          {group.hasLock ? "바꾸기" : "비밀번호 걸기"}
        </Button>
      </DialogFooter>
    </form>
  );
}
