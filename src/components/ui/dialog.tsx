import * as React from "react"
import { XIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { useLeaving } from "@/components/motion"
import { cn } from "@/lib/utils"

const OpenContext = React.createContext(true)

/** Exit 안에서 사라지는 중이면 open이 그대로여도 닫히는 움직임을 시작한다. */
export function Dialog({ open, ...props }: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const shown = useLeaving() ? false : open
  return (
    <OpenContext value={shown ?? true}>
      <DialogPrimitive.Root open={shown} {...props} />
    </OpenContext>
  )
}
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

export function DialogContent({ className, children, showCloseButton = true, onPointerDownOutside, ...props }: React.ComponentProps<typeof DialogPrimitive.Content> & { showCloseButton?: boolean }) {
  const open = React.use(OpenContext)
  // 닫히는 동안에는 마지막 내용을 그대로 보여 주고, 다시 눌리거나 엔터가 한 번 더 먹지 않게 막는다.
  const shown = React.useRef(children)
  if (open) shown.current = children
  const openedAt = React.useRef(0)
  React.useLayoutEffect(() => {
    if (open) openedAt.current = performance.now()
  }, [open])
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/30 duration-200 data-[state=closed]:pointer-events-none! data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 dark:bg-black/55" />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        inert={!open}
        // 닫히는 동안 여는 단추를 누르면, 그 누름이 뒤늦게 "바깥을 눌렀다"로 처리되어 방금 다시 연 창을 닫는다. 열리기 전의 누름은 넘긴다.
        onPointerDownOutside={(event) => {
          if (event.detail.originalEvent.timeStamp < openedAt.current) event.preventDefault()
          onPointerDownOutside?.(event)
        }}
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border bg-popover p-5 text-popover-foreground shadow-xl outline-none duration-200 ease-soft",
          "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-96 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-96 data-[state=open]:slide-in-from-bottom-2",
          className,
        )}
        {...props}
      >
        {shown.current}
        {showCloseButton && (
          <DialogPrimitive.Close
            aria-label="닫기"
            className="absolute top-3.5 right-3.5 grid size-7 touch:-m-1.5 touch:size-10 place-items-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <XIcon className="size-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-header" className={cn("flex flex-col gap-1 pr-8", className)} {...props} />
}

export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-footer" className={cn("flex justify-end gap-2", className)} {...props} />
}

export function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn("text-base font-semibold", className)} {...props} />
}

export function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description data-slot="dialog-description" className={cn("text-sm text-muted-foreground", className)} {...props} />
}
