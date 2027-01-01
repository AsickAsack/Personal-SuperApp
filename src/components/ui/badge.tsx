import * as React from "react"
import { cn } from "@/lib/utils"
import { tagStyle, type TagColor } from "@/lib/tagColors"

/** 분류, 상태 표시. color는 라이트와 다크를 함께 맞춘 공통 태그 색이다. */
export function Badge({ className, color = "gray", style, ...props }: Omit<React.ComponentProps<"span">, "color"> & { color?: TagColor }) {
  return (
    <span
      data-slot="badge"
      style={{ ...tagStyle(color), ...style }}
      className={cn("inline-flex h-5 w-fit shrink-0 items-center gap-1 rounded px-1.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3", className)}
      {...props}
    />
  )
}
