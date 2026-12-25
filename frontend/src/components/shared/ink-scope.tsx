import type { ComponentProps } from "react"

import { InkContext } from "@/components/ui/ink"
import type { Ink } from "@/contracts/constants"

/** Everything inside takes the colours of a cover, also the sheets, menus and lists that open from it. */
export function InkScope({
  ink,
  ...props
}: ComponentProps<"div"> & {
  /** Missing while the show or song is loading. */
  ink: Ink | undefined
}) {
  return (
    <InkContext value={ink}>
      <div data-ink={ink} {...props} />
    </InkContext>
  )
}
