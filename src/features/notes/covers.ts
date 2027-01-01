import type { CSSProperties } from "react";
import { tagSolid, tagStyle, type TagColor } from "@/lib/tagColors";

/** 기본 표지. 분류 색 변수로만 그려서 테마와 라이트·다크를 그대로 따른다. */
export const COVER_DESIGNS: { id: string; label: string; style: CSSProperties }[] = [
  design("dots", "물방울", `radial-gradient(${soft("pink", 45)} 22%, transparent 24%) 0 0 / 1.25rem 1.25rem`, "pink"),
  design("stripes", "줄무늬", `repeating-linear-gradient(90deg, ${soft("blue", 28)} 0 0.625rem, transparent 0.625rem 1.25rem)`, "blue"),
  design("check", "체크", `linear-gradient(90deg, ${soft("green", 26)} 50%, transparent 50%) 0 0 / 1.5rem 1.5rem, linear-gradient(${soft("green", 26)} 50%, transparent 50%) 0 0 / 1.5rem 1.5rem`, "green"),
  design("scale", "물결", `radial-gradient(circle at 50% 100%, transparent 0.5rem, ${soft("teal", 45)} 0.5rem 0.625rem, transparent 0.625rem) 0 0 / 1.25rem 0.75rem`, "teal"),
  design("lined", "공책", `linear-gradient(90deg, transparent 1.75rem, ${soft("red", 50)} 1.75rem 1.8125rem, transparent 1.8125rem), repeating-linear-gradient(transparent 0 0.9375rem, ${soft("blue", 30)} 0.9375rem 1rem)`, "yellow"),
  design("weave", "격자", `linear-gradient(45deg, ${soft("orange", 28)} 25%, transparent 25% 75%, ${soft("orange", 28)} 75%) 0 0 / 1rem 1rem, linear-gradient(-45deg, ${soft("orange", 18)} 25%, transparent 25% 75%, ${soft("orange", 18)} 75%) 0 0 / 1rem 1rem`, "orange"),
  design("dawn", "새벽", `linear-gradient(180deg, ${soft("blue", 55)}, ${soft("pink", 45)} 60%, ${soft("yellow", 45)})`, "blue"),
  design("dusk", "노을", `linear-gradient(165deg, ${soft("purple", 90)}, ${soft("pink", 80)} 50%, ${soft("orange", 70)})`, "purple"),
  design(
    "night", "밤하늘",
    `radial-gradient(rgb(255 255 255 / 0.9) 0.0625rem, transparent 0.0938rem) 0.5rem 0.25rem / 2.75rem 2.25rem, radial-gradient(rgb(255 255 255 / 0.6) 0.0625rem, transparent 0.0938rem) 1.75rem 1.5rem / 3.5rem 3rem, linear-gradient(oklch(0.3 0.07 275), oklch(0.44 0.09 290))`,
  ),
];

function soft(color: TagColor, percent: number) {
  return `color-mix(in oklab, ${tagSolid(color)} ${percent}%, transparent)`;
}
function design(id: string, label: string, images: string, base?: TagColor) {
  return { id, label, style: { background: base ? `${images}, var(--tag-${base}-bg)` : images } };
}

const DEFAULT: CSSProperties = tagStyle("gray");

/** 'file:'이 아닌 cover 값을 그리는 방법 */
export function coverStyle(cover: string): CSSProperties {
  if (cover.startsWith("color:")) return { backgroundColor: tagStyle(cover.slice(6) as TagColor).backgroundColor };
  if (cover.startsWith("design:")) return COVER_DESIGNS.find((d) => d.id === cover.slice(7))?.style ?? DEFAULT;
  return DEFAULT;
}
