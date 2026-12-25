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
import { useOpener } from "@/components/shared/use-opener"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

/**
 * A dialog on desktop, a bottom drawer on phones. The title and the buttons stay in view, on phones above the keyboard
 * and the safe area. Only what is between them scrolls, except where large text leaves too little room for that.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  step,
  footer,
  wide = false,
  disablePointerDismissal,
  initialFocus,
  finalFocus,
  fallbackFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** On a computer it has room for a week. */
  wide?: boolean
  /** A press outside leaves the dialog open. */
  disablePointerDismissal?: boolean
  /** Where the focus goes on a computer. A phone would open its keyboard over what there is to read first. */
  initialFocus?: () => HTMLElement | null
  /** Where the focus goes on closing. null, or left out: back to the button that opened it. false: it stays. */
  finalFocus?: () => HTMLElement | null | false
  /** Where it goes when that button is gone. */
  fallbackFocus?: () => HTMLElement | null
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Which of several contents this is. Another one starts at its top, however far down the one before was read. */
  step?: string
  /** Cancel first, the main button last. */
  footer: ReactNode
}) {
  const isMobile = useIsMobile()
  const opener = useOpener(open, fallbackFocus)
  const goOn = () => finalFocus?.() ?? opener()

  if (isMobile) {
    return (
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        disablePointerDismissal={disablePointerDismissal}
      >
        <DrawerContent finalFocus={goOn} className="max-h-[92dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{title}</DrawerTitle>
            {description && (
              <DrawerDescription>{description}</DrawerDescription>
            )}
          </DrawerHeader>
          {children && (
            <Middle step={step} className="px-5">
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
        finalFocus={goOn}
        className={cn(
          "flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:p-0",
          wide && "max-w-2xl"
        )}
      >
        <DialogHeader className="p-6 pr-14 pb-3">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children && (
          <Middle step={step} className="px-6">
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
  className,
  children,
}: {
  step: string | undefined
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
  return (
    <div
      data-more={more || undefined}
      className={cn(
        "peer min-h-0 flex-1 overflow-y-auto pt-1 pb-2 tight:flex-none",
        className
      )}
    >
      {children}
      <div ref={end} className="-mt-px h-px" />
    </div>
  )
}
