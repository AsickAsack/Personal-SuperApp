import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** 비밀번호를 넣어 잠금을 푼다. 풀리면 부르는 쪽이 원래 화면으로 바꾼다. */
export function UnlockForm({ hint, autoFocus = true, onUnlock, className, children }: { hint: string; autoFocus?: boolean; onUnlock: (secret: string) => Promise<boolean>; className?: string; children?: ReactNode }) {
  const [secret, setSecret] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "wrong">("idle");
  return (
    <form
      className={cn("flex w-72 max-w-full flex-col items-center gap-3", className)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!secret || state === "checking") return;
        setState("checking");
        if (await onUnlock(secret)) return;
        setState("wrong");
        setSecret("");
      }}
    >
      {children}
      <div className={cn("flex w-full gap-1.5", state === "wrong" && "animate-shake")}>
        <Input
          type="password"
          autoFocus={autoFocus}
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
  );
}
