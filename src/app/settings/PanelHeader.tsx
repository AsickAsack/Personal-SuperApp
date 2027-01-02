import type { ReactNode } from "react";

/** 설정 창 항목의 제목. 오른쪽 위의 닫기 단추와 겹치지 않게 자리를 비운다. */
export function PanelHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid gap-1 md:pr-8">
      <h2 className="text-base font-semibold">{title}</h2>
      {children && <p className="text-sm break-words text-muted-foreground">{children}</p>}
    </div>
  );
}
