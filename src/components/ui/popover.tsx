import * as React from "react"
import { Popover as PopoverPrimitive } from "radix-ui"
import { useLeaving } from "@/components/motion"
import { cn } from "@/lib/utils"
import { menuPanel } from "./menu-styles"

/** Exit 안에서 사라지는 중이면 open이 그대로여도 닫히는 움직임을 시작한다. */
export function Popover({ open, ...props }: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root open={useLeaving() ? false : open} {...props} />
}
export const PopoverTrigger = PopoverPrimitive.Trigger
export const PopoverAnchor = PopoverPrimitive.Anchor
export const PopoverClose = PopoverPrimitive.Close

export function PopoverContent({ className, align = "start", sideOffset = 4, ...props }: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        inert={useLeaving()}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(menuPanel, "origin-(--radix-popover-content-transform-origin) w-72 p-3", className)}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}
