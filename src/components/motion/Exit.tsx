import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";

/** 닫히는 움직임이 끝날 때까지 남겨 두는 시간. motion.css의 사라지는 움직임은 이보다 짧다. */
const LINGER = 250;

const LeavingContext = createContext(false);

/** Exit 안에서 지금 사라지는 중인지. 공통 창(Dialog, Popover)은 스스로 이 값을 보고 닫힌다. */
export const useLeaving = () => use(LeavingContext);

/**
 * `{open && <Panel />}`처럼 바로 없어지는 것을 감싸면, 없어진 뒤에도 마지막 모습을 잠깐 남겨 닫히는 움직임을 보여 준다.
 * 안의 컴포넌트는 useLeaving()이 참일 때 나가는 움직임을 하고, 다시 눌리지 않게 inert를 단다.
 */
export function Exit({ children }: { children: ReactNode }) {
  const outer = useLeaving();
  const showing = Boolean(children);
  const last = useRef(children);
  if (showing) last.current = children;
  const [gone, setGone] = useState(!showing);
  if (showing && gone) setGone(false);

  useEffect(() => {
    if (showing) return;
    const timer = window.setTimeout(() => {
      last.current = null;
      setGone(true);
    }, LINGER);
    return () => window.clearTimeout(timer);
  }, [showing]);

  return <LeavingContext value={outer || !showing}>{showing ? children : gone ? null : last.current}</LeavingContext>;
}

/** 높이가 부드럽게 늘고 줄며 접히는 칸 */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return <Exit>{open && <CollapseBody>{children}</CollapseBody>}</Exit>;
}

function CollapseBody({ children }: { children: ReactNode }) {
  const leaving = useLeaving();
  return (
    <div inert={leaving} className={leaving ? "grid animate-collapse grid-rows-[1fr]" : "grid animate-expand grid-rows-[1fr]"}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
