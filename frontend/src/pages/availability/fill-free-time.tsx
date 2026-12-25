import { lazy, type ReactNode, Suspense, useCallback, useState } from "react"
import { useLocation } from "react-router-dom"

import {
  FillFreeTimeContext,
  type ToFill,
} from "@/pages/availability/use-fill-free-time"

const FillFreeTimeDialog = lazy(async () => ({
  default: (await import("@/pages/availability/fill-free-time-dialog"))
    .FillFreeTimeDialog,
}))

/**
 * Around the whole app and not around a row or a card: the line that opens the sheet may be gone as soon as the first
 * time is saved. The sheet closes when the page changes, also with Back.
 */
export function FillFreeTime({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [sheet, setSheet] = useState<{
    id: number
    fill: ToFill
    /** null: just opened. */
    page: string | null
    open: boolean
  } | null>(null)
  const open = useCallback(
    (fill: ToFill) =>
      setSheet((last) => ({
        id: (last?.id ?? 0) + 1,
        fill,
        page: null,
        open: true,
      })),
    []
  )
  if (sheet && sheet.page !== pathname)
    setSheet({
      ...sheet,
      page: pathname,
      open: sheet.open && sheet.page === null,
    })

  return (
    <FillFreeTimeContext value={open}>
      {children}
      {sheet && (
        <Suspense>
          <FillFreeTimeDialog
            key={sheet.id}
            {...sheet.fill}
            open={sheet.open}
            onClose={() => setSheet((last) => last && { ...last, open: false })}
          />
        </Suspense>
      )}
    </FillFreeTimeContext>
  )
}
