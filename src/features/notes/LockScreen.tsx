import { useEffect, useState } from "react";
import { useRepos } from "@/app/context";
import { PageHeader } from "@/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useTreeContext } from "./context";
import { BookCover } from "./Cover";
import { noteTitle } from "./tree";

/** 잠긴 그룹이나 그 안의 메모를 열었을 때. 풀면 저장소가 알려 주어 원래 화면으로 바뀐다. */
export function LockScreen({ groupId, embedded }: { groupId: string; embedded: boolean }) {
  const { notes } = useRepos();
  const group = useTreeContext()?.byId.get(groupId);
  const [secret, setSecret] = useState("");
  const [hint, setHint] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "wrong">("idle");
  useEffect(() => {
    let live = true;
    void notes.lockHint(groupId).then((text) => live && setHint(text));
    return () => void (live = false);
  }, [notes, groupId]);

  return (
    <>
      {!embedded && <PageHeader title={noteTitle(group)} />}
      <form
        className="m-auto flex w-72 animate-page flex-col items-center gap-3 pb-24"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!secret || state === "checking") return;
          setState("checking");
          if (await notes.unlock(groupId, secret)) return;
          setState("wrong");
          setSecret("");
        }}
      >
        <BookCover cover={group?.cover ?? ""} locked className="w-32" />
        <h1 className="mt-2 max-w-full truncate text-lg font-semibold">{noteTitle(group)}</h1>
        <div className={cn("flex w-full gap-1.5", state === "wrong" && "animate-shake")}>
          <Input
            type="password"
            autoFocus
            autoComplete="off"
            aria-label="비밀번호"
            placeholder="비밀번호"
            value={secret}
            aria-invalid={state === "wrong"}
            onChange={(e) => {
              setSecret(e.target.value);
              if (state === "wrong") setState("idle");
            }}
          />
          <Button type="submit" size="sm" className="h-8" disabled={!secret || state === "checking"}>
            열기
          </Button>
        </div>
        <p role="status" className="min-h-10 text-center text-xs leading-5 text-muted-foreground">
          {state === "wrong" && <span className="block text-destructive">비밀번호가 맞지 않습니다. 잊었으면 복구 코드를 넣으세요.</span>}
          {hint && `힌트: ${hint}`}
        </p>
      </form>
    </>
  );
}
