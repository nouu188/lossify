import type { ReactNode } from "react"

import { sheetCode } from "@/components/shared/sheet-code"
import { useOpener } from "@/components/shared/use-opener"
import { useIsMobile } from "@/hooks/use-mobile"
import { notify } from "@/lib/notify"
import { textsNow } from "@/texts"

export interface SheetProps {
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
  /** Over a page that is dark in either theme. */
  dark?: boolean
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** For a list with a search field, whether somebody is searching: meanwhile the dialog stays as tall as it was. */
  isSearching?: boolean
  /** Which of several contents this is. Another one starts at its top, however far down the one before was read. */
  step?: string
  /** Cancel first, the main button last. */
  footer: ReactNode
}

/**
 * A dialog on desktop, a bottom drawer on phones. The title and the buttons stay in view, on phones above the keyboard
 * and the safe area. Only what is between them scrolls, except where large text leaves too little room for that.
 */
export function ResponsiveDialog({
  finalFocus,
  fallbackFocus,
  ...sheet
}: SheetProps) {
  const { open, onOpenChange } = sheet
  const opener = useOpener(open, fallbackFocus)
  const isMobile = useIsMobile()
  sheetCode.useWanted(open, () => {
    notify.error(textsNow().common.needsConnection)
    onOpenChange(false)
  })

  return (
    <sheetCode.Part
      {...sheet}
      isMobile={isMobile}
      finalFocus={() => finalFocus?.() ?? opener()}
    />
  )
}
