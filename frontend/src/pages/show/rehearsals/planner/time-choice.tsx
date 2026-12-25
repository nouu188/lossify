import { Check } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/** One suggested time. Its circle stands under the edge of the page, and the tint of the chosen one goes beyond it. */
export function TimeChoice({
  selected,
  isOneOfMany = false,
  onPick,
  className,
  children,
}: {
  selected: boolean
  /** Several can be chosen: then it is a square. */
  isOneOfMany?: boolean
  onPick: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPick}
      className={cn(
        "-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-lg px-2 py-2.5 text-left transition-colors duration-(--duration-fast)",
        selected ? "ink-tint" : "hover:bg-muted",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 grid size-5 shrink-0 place-items-center border",
          isOneOfMany ? "rounded-[4px]" : "rounded-full",
          selected
            ? "border-primary bg-primary text-primary-foreground"
            : "border-input"
        )}
      >
        {selected && <Check className="size-3.5" />}
      </span>
      {/* With very large text a day still fits into one line: "Chủ nhật 27/12," */}
      <span className="min-w-0 flex-1 @max-[14rem]:text-[length:min(1rem,8cqi)]">
        {children}
      </span>
    </button>
  )
}
