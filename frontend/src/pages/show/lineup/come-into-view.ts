import type { FocusEvent } from "react"

/**
 * For what is in a column: browsers take it for visible when it lies under a pinned column. Only on the way through the
 * table: when its own list closes, the reader is here already and the page stays where it is.
 */
export function comeIntoView({
  currentTarget,
  relatedTarget: before,
}: FocusEvent<HTMLElement>) {
  if (
    currentTarget.matches(":focus-visible") &&
    before &&
    !before.closest("[data-base-ui-portal]")
  )
    currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })
}
