import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import type { SheetProps } from "@/components/shared/responsive-dialog"
import { SteadyBox } from "@/components/shared/steady-box"
import { cn } from "@/lib/utils"

/** ResponsiveDialog, once it is wanted. The focus is its business: it knows what had it before. */
export function ResponsiveDialogFull({
  open,
  onOpenChange,
  title,
  description,
  children,
  step,
  isSearching,
  footer,
  wide = false,
  disablePointerDismissal,
  initialFocus,
  finalFocus,
  dark = false,
  isMobile,
}: Omit<SheetProps, "finalFocus" | "fallbackFocus"> & {
  isMobile: boolean
  finalFocus: () => HTMLElement | boolean
}) {
  if (isMobile) {
    return (
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        disablePointerDismissal={disablePointerDismissal}
      >
        <DrawerContent
          finalFocus={finalFocus}
          className={cn("max-h-[92dvh]", dark && "dark")}
        >
          <DrawerHeader className="text-left">
            <DrawerTitle>{title}</DrawerTitle>
            {description && (
              <DrawerDescription>{description}</DrawerDescription>
            )}
          </DrawerHeader>
          {children && (
            <Middle step={step} isSearching={isSearching} className="px-5">
              {children}
            </Middle>
          )}
          <DrawerFooter className={FOOTER}>{footer}</DrawerFooter>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      disablePointerDismissal={disablePointerDismissal}
    >
      <DialogContent
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={cn(
          "flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:p-0",
          wide && "max-w-2xl",
          dark && "dark"
        )}
      >
        <DialogHeader className="p-6 pr-14 pb-3">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children && (
          <Middle step={step} isSearching={isSearching} className="px-6">
            {children}
          </Middle>
        )}
        <DialogFooter className={cn(FOOTER, "px-6 pb-6")}>
          {footer}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** A line above the buttons while something is hidden behind them. */
const FOOTER = "border-t border-transparent pt-3 peer-data-more:border-border"

/** The part that scrolls. */
function Middle({
  step,
  isSearching,
  className,
  children,
}: {
  step: string | undefined
  isSearching: boolean | undefined
  className: string
  children: ReactNode
}) {
  const end = useRef<HTMLDivElement>(null)
  const shown = useRef(step)
  useLayoutEffect(() => {
    if (shown.current === step) return
    shown.current = step
    // The part itself, and what is around it where everything scrolls together.
    let box = end.current?.parentElement
    for (; box && box !== document.body; box = box.parentElement)
      box.scrollTop = 0
  }, [step])
  const [more, setMore] = useState(false)
  useEffect(() => {
    if (!end.current) return
    const observer = new IntersectionObserver(
      (entries) => setMore(!entries.at(-1)?.isIntersecting),
      { root: end.current.parentElement }
    )
    observer.observe(end.current)
    return () => observer.disconnect()
  }, [])
  const props = {
    "data-more": more || undefined,
    className: cn(
      "peer min-h-0 flex-1 overflow-y-auto pt-1 pb-2 tight:flex-none",
      className
    ),
    children: (
      <>
        {children}
        <div ref={end} className="-mt-px h-px" />
      </>
    ),
  }
  return isSearching === undefined ? (
    <div {...props} />
  ) : (
    <SteadyBox isHeld={isSearching} {...props} />
  )
}
