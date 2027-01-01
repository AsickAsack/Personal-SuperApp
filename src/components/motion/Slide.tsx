import { useLayoutEffect, useRef, type ReactNode } from "react";
import { swipe } from "@/lib/swipe";
import { cn } from "@/lib/utils";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 달이나 탭처럼 앞뒤가 있는 화면. value가 커지면 오른쪽에서, 작아지면 왼쪽에서 밀려 들어온다.
 * scope(월/주 같은 보기)가 바뀌면 방향 없이 나타난다. 안의 내용을 새로 만들지 않아 스크롤과 입력 상태가 그대로다.
 * swipe를 주면 손가락으로 옆으로 밀 때 1(다음)이나 -1(이전)로 부른다.
 */
export function Slide({ value, scope, swipe: step, className, children }: { swipe?: (direction: 1 | -1) => void; value: string | number; scope?: string; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef({ value, scope });
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { value, scope };
    if ((before.value === value && before.scope === scope) || reduced()) return;
    const from = before.scope !== scope ? "0 8px" : value > before.value ? "24px 0" : "-24px 0";
    const motion = box.current!.animate({ opacity: [0, 1], translate: [from, "0 0"] }, { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    return () => motion.cancel();
  }, [value, scope]);
  return (
    <div ref={box} {...(step && swipe(step))} className={cn("animate-page", className)}>
      {children}
    </div>
  );
}
