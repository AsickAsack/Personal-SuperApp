import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

export function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-3", className)} {...props} />
}

/** 고른 탭 뒤의 밝은 바탕은 탭마다 두지 않고 하나만 두어, 탭을 바꾸면 그 자리로 미끄러진다. */
export function TabsList({ className, children, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  const list = React.useRef<HTMLDivElement>(null)
  const thumb = React.useRef<HTMLSpanElement>(null)
  React.useLayoutEffect(() => {
    const place = () => {
      const tab = list.current!.querySelector<HTMLElement>("[role=tab][data-state=active]")
      thumb.current!.hidden = !tab
      if (tab) Object.assign(thumb.current!.style, { left: `${tab.offsetLeft}px`, width: `${tab.offsetWidth}px` })
    }
    place()
    const changed = new MutationObserver(place)
    changed.observe(list.current!, { subtree: true, attributeFilter: ["data-state"] })
    const resized = new ResizeObserver(place)
    resized.observe(list.current!)
    return () => {
      changed.disconnect()
      resized.disconnect()
    }
  }, [])
  return (
    <TabsPrimitive.List ref={list} className={cn("relative inline-flex h-8 touch:h-9 w-fit items-center gap-0.5 rounded-lg bg-muted p-0.5", className)} {...props}>
      <span ref={thumb} aria-hidden className="absolute inset-y-0.5 rounded-md bg-background shadow-xs transition-[left,width] duration-200 ease-soft dark:bg-accent" />
      {children}
    </TabsPrimitive.List>
  )
}

export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "relative inline-flex h-7 touch:h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:font-medium data-[state=active]:text-foreground [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  )
}

export function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("flex-1 outline-none", className)} {...props} />
}
