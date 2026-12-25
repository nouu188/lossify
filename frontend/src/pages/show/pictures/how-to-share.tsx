import { ChevronDown } from "lucide-react"
import { useId, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { useMediaQuery } from "@/hooks/use-media-query"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** How to open pictures in Drive to everybody who has the link, folded. For admins: they are the ones who add links. */
export function HowToShare({
  label,
  then,
  variant = "ghost",
  className,
  beside,
  children,
}: {
  /** Left out: "How to share them". */
  label?: string
  /** What comes after it: a look at the page, or a link to paste. */
  then: "retry" | "paste"
  variant?: "ghost" | "outline"
  className?: string
  /** Other buttons of the same row. */
  beside?: ReactNode
  /** Under the steps. */
  children?: ReactNode
}) {
  const { pictures: t } = useTexts("pictures")
  const [open, setOpen] = useState(false)
  const stepsId = useId()
  // Drive has other menus there than on a computer.
  const isPhone = useMediaQuery("(pointer: coarse)")
  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={variant}
          size="sm"
          aria-expanded={open}
          aria-controls={open ? stepsId : undefined}
          onClick={() => setOpen(!open)}
          className={cn(
            "h-auto min-h-8 py-1.5 text-left whitespace-normal pointer-coarse:min-h-11",
            variant === "ghost" && "-ml-3 text-muted-foreground"
          )}
        >
          {label ?? t.share.button}
          <ChevronDown
            data-icon="inline-end"
            aria-hidden="true"
            className={cn(
              "transition-transform duration-(--duration-fast)",
              open && "rotate-180"
            )}
          />
        </Button>
        {beside}
      </div>
      {open && (
        <div id={stepsId} className="mt-2 grid max-w-prose gap-3 text-sm">
          <ol className="grid list-decimal gap-1.5 pl-5">
            {(isPhone ? t.share.onPhone : t.share.onComputer).map((step) => (
              <li key={step}>{step}</li>
            ))}
            <li>{then === "retry" ? t.share.thenRetry : t.share.thenPaste}</li>
          </ol>
          <p className="text-muted-foreground">{t.share.blocked}</p>
          {children}
        </div>
      )}
    </div>
  )
}
