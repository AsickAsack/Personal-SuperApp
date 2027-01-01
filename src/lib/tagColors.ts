import type { CSSProperties } from "react";

export const TAG_COLORS = ["gray", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export const TAG_LABEL: Record<TagColor, string> = {
  gray: "회색", red: "빨강", orange: "주황", yellow: "노랑", green: "초록", teal: "청록", blue: "파랑", purple: "보라", pink: "분홍",
};

/** 옅은 배경 + 진한 글자. 분류, 캘린더 일정에 쓴다. */
export const tagStyle = (color: TagColor): CSSProperties => ({
  backgroundColor: `var(--tag-${color}-bg)`,
  color: `var(--tag-${color}-fg)`,
});

/** 점, 막대, 상태 칸처럼 색 자체를 보여줄 때 쓴다. 흰 글자를 올릴 수 있다. */
export const tagSolid = (color: TagColor) => `var(--tag-${color})`;
