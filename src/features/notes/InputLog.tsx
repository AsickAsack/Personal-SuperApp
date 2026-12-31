import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";

const EVENTS = ["keydown", "compositionstart", "compositionupdate", "compositionend", "beforeinput", "input"] as const;
const LIMIT = 600;

/** 한글 입력이 깨질 때 원인을 찾기 위한 기록. 메모 내용이 들어 있으므로 사용자가 직접 복사할 때만 밖으로 나간다. */
export function InputLog({ target, readDocument }: { target: RefObject<HTMLElement | null>; readDocument: () => unknown }) {
  const lines = useRef<string[]>([]);
  const [count, setCount] = useState(0);
  const [exported, setExported] = useState<string>();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = target.current;
    if (!el) return;
    const start = performance.now();
    const record = (event: Event) => {
      if (event.target instanceof HTMLTextAreaElement) return;
      const e = event as Partial<InputEvent & KeyboardEvent>;
      const sel = getSelection();
      const parts = [
        Math.round(performance.now() - start),
        event.type,
        e.inputType,
        e.key && `key=${e.key}/${e.keyCode}`,
        e.data != null && `data=${JSON.stringify(e.data)}`,
        e.isComposing && "조합중",
        sel?.anchorNode && `커서=${sel.anchorOffset}~${sel.focusOffset} in ${JSON.stringify(sel.anchorNode.textContent?.slice(-30))}`,
      ];
      lines.current.push(parts.filter(Boolean).join(" "));
      if (lines.current.length > LIMIT) lines.current.shift();
    };
    EVENTS.forEach((type) => el.addEventListener(type, record, true));
    // 입력을 방해하지 않도록 화면 갱신은 1초에 한 번만 한다.
    const tick = window.setInterval(() => setCount(lines.current.length), 1000);
    return () => {
      EVENTS.forEach((type) => el.removeEventListener(type, record, true));
      window.clearInterval(tick);
    };
  }, [target]);

  const exportLog = async () => {
    const text = [navigator.userAgent, ...lines.current, "문서:", JSON.stringify(readDocument())].join("\n");
    setExported(text);
    setCopied(await navigator.clipboard.writeText(text).then(() => true, () => false));
  };

  return (
    <footer className="shrink-0 space-y-2 border-t bg-sidebar p-2 text-xs">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-muted-foreground tabular-nums">입력 기록 {count}개</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            lines.current = [];
            setCount(0);
            setExported(undefined);
          }}
        >
          지우기
        </Button>
        <Button variant="outline" size="sm" onClick={exportLog}>
          {copied && exported ? "복사됨" : "복사"}
        </Button>
      </div>
      {exported && !copied && (
        <textarea
          readOnly
          value={exported}
          aria-label="입력 기록 내용"
          onFocus={(e) => e.target.select()}
          className="h-24 w-full rounded-md border bg-background p-2 font-mono"
        />
      )}
    </footer>
  );
}
