import * as React from "react"
import { Tooltip as TooltipPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

/** App 최상단에 한 번 있으므로 기능 화면에서는 Hint나 Tooltip만 쓴다. */
export function TooltipProvider(props: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider delayDuration={400} skipDelayDuration={100} {...props} />
}
export const Tooltip = TooltipPrimitive.Root
export const TooltipTrigger = TooltipPrimitive.Trigger

export function TooltipContent({ className, sideOffset = 6, ...props }: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn("z-50 flex items-center gap-2 rounded-md bg-foreground px-2 py-1 text-xs text-background origin-(--radix-tooltip-content-transform-origin) animate-in duration-150 ease-soft fade-in-0 zoom-in-95", className)}
        {...props}
      />
    </TooltipPrimitive.Portal>
  )
}

/** 아이콘 버튼에 이름과 단축키를 붙인다. */
export function Hint({ label, shortcut, side = "bottom", children }: { label: string; shortcut?: string; side?: "top" | "right" | "bottom" | "left"; children: React.ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>
        {label}
        {shortcut && <span className="opacity-60">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  )
}
