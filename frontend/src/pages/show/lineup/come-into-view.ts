import type { FocusEvent } from "react"

/** For what is in a column: browsers take it for visible when it lies under a pinned column. */
export function comeIntoView({ currentTarget }: FocusEvent<HTMLElement>) {
  if (currentTarget.matches(":focus-visible"))
    currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })
}
