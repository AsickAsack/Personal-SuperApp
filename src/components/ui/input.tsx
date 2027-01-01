import * as React from "react"
import { cn } from "@/lib/utils"

export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-8 touch:min-h-10 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 selection:bg-primary/20 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/20",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 aria-invalid:border-destructive aria-invalid:ring-destructive/20",
        className,
      )}
      {...props}
    />
  )
}
