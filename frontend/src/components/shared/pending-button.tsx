import { Loader2 } from "lucide-react"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { useTexts } from "@/texts"

/**
 * While pending, the verb changes (`pendingLabel`, or else "Saving…"), the button stays
 * focusable (aria-disabled, not disabled) and repeat presses are ignored.
 */
export function PendingButton({
  pending = false,
  pendingLabel,
  blocked = false,
  children,
  onClick,
  ...props
}: ComponentProps<typeof Button> & {
  pending?: boolean
  pendingLabel?: string
  /** Looks unavailable (aria-disabled) without the pending verb, e.g. until a typed confirmation matches. */
  blocked?: boolean
}) {
  const t = useTexts()
  type ClickEvent = Parameters<
    NonNullable<ComponentProps<typeof Button>["onClick"]>
  >[0]
  const handleClick = (event: ClickEvent) => {
    if (pending || blocked) {
      event.preventDefault()
      return
    }
    onClick?.(event)
  }
  return (
    <Button
      {...props}
      aria-disabled={pending || blocked || undefined}
      aria-busy={pending || undefined}
      onClick={handleClick}
    >
      {pending ? (
        <>
          <Loader2
            className="animate-spin"
            data-icon="inline-start"
            aria-hidden="true"
          />
          {pendingLabel ?? t.common.saving}
        </>
      ) : (
        children
      )}
    </Button>
  )
}
