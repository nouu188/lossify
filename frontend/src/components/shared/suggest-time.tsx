import { lazy, Suspense, useState } from "react"

import { Button } from "@/components/ui/button"
import type { Suggesting } from "@/components/shared/suggest-time-dialog"
import { useTexts } from "@/texts"

const SuggestTimeDialog = lazy(
  () => import("@/components/shared/suggest-time-dialog")
)

/** Opens the dialog for another time of a rehearsal, whether it has one already or not. */
export function SuggestTime({
  variant = "outline",
  className,
  ...of
}: Suggesting & {
  variant?: "outline" | "ghost" | "ink-ghost"
  className?: string
  /** The last time that can be suggested takes the button with it. */
  fallbackFocus: () => HTMLElement | null
}) {
  const { poll: words } = useTexts().shared
  const [isOpen, setIsOpen] = useState(false)
  /** Once opened it stays, so that it can close as it opened. */
  const [wasOpen, setWasOpen] = useState(false)
  return (
    <>
      <Button
        variant={variant}
        size="sm"
        className={className}
        onClick={() => {
          setWasOpen(true)
          setIsOpen(true)
        }}
      >
        {words.suggest}
      </Button>
      {wasOpen && (
        <Suspense>
          <SuggestTimeDialog {...of} open={isOpen} onOpenChange={setIsOpen} />
        </Suspense>
      )}
    </>
  )
}
