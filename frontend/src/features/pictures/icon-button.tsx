import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * A sign without words, on the bar of the dock and on the full screen. It grows with large text only as far as the
 * width of the screen allows: five of them stand beside words.
 */
export function IconButton({
  label,
  isOff = false,
  onClick,
  className,
  ...props
}: ComponentProps<typeof Button> & {
  label: string
  /** Nothing to do at the moment. It keeps the focus, so that the keys go on working. */
  isOff?: boolean
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-disabled={isOff || undefined}
      onClick={isOff ? undefined : onClick}
      className={cn(
        "size-[max(44px,min(2.75rem,12vw))] aria-pressed:bg-muted [&_svg]:size-[41%]!",
        className
      )}
      {...props}
    />
  )
}
