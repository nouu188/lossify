import { useState } from "react"

import type { MeDto } from "@/contracts/api"
import { hasNewChoice } from "@/features/language/new-choice"
import { useShortWait } from "@/hooks/use-short-wait"
import { useLanguage } from "@/texts"

/**
 * True while the first page should still wait: on a device that this person has not used before, their own language is
 * on its way (keep-language.tsx) and would replace every word a moment later. Only at the start; a page that is there
 * never goes again for this.
 */
export function useOwnLanguageWait(me: MeDto | undefined): boolean {
  const language = useLanguage()
  const [isSettled, setSettled] = useState(false)
  const saved = me?.user.language
  const isComing =
    !isSettled && !!saved && saved !== language && !hasNewChoice()
  const { waits } = useShortWait(isComing)
  if (me && !waits && !isSettled) setSettled(true)
  return waits
}
