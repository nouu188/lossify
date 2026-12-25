import { createContext, use } from "react"

import { InkContext } from "@/components/ui/ink"
import type { PersonRefDto } from "@/contracts/api"
import type { Ink } from "@/contracts/constants"
import { byName } from "@/contracts/logic"

/** What the sheet for somebody else's free time is opened with. */
export interface ToFill {
  /** One after the other. */
  people: PersonRefDto[]
  /** Monday of the week to open, "2027-01-04". Left out: the first one that they can still fill in as a whole. */
  week?: string
  /** Of the place it is opened from. */
  ink: Ink | undefined
  /** Where the focus goes when what opened it is gone, because nobody is missing any more. */
  fallbackFocus: () => HTMLElement | null
}

export const FillFreeTimeContext = createContext<(fill: ToFill) => void>(
  () => {}
)

/** Opens that sheet, from wherever an admin meets missing free time. */
export function useFillFreeTime() {
  const open = use(FillFreeTimeContext)
  const ink = use(InkContext)
  return (
    people: PersonRefDto[],
    fallbackFocus?: () => HTMLElement | null,
    week?: string
  ) =>
    open({
      // The same order from every place: whoever has just written in the chat is found by name.
      people: [...people].sort(byName),
      week,
      ink,
      // It may have gone too, with the page it is on.
      fallbackFocus: () => fallbackFocus?.() ?? document.getElementById("main"),
    })
}
