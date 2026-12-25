import { useEffect, useState } from "react"

import { latePart } from "@/lib/late-part"
import { notify } from "@/lib/notify"
import { usesOf } from "@/pages/show/lineup/part-columns"
import type { RemoveColumnProps } from "@/pages/show/lineup/remove-column"
import { useTexts } from "@/texts"

const removeColumn = latePart(async () => {
  const code = await import("@/pages/show/lineup/remove-column")
  return code.RemoveColumn
})

/**
 * Takes a column out of the table. One that was only opened closes at once. A part that songs have is removed from all of
 * them together, once the reader has seen which songs these are and who is on it (`RemoveColumn`).
 */
export function useRemoveColumn({
  hasTable,
  announce,
  ...column
}: Omit<RemoveColumnProps, "asked"> & {
  /** The setlist is shown with columns. */
  hasTable: boolean
  announce: (message: string) => void
}) {
  const { songs, canRemove, setAddedParts } = column
  const t = useTexts("show")
  const [asked, setAsked] = useState<RemoveColumnProps["asked"]>(null)
  useEffect(() => {
    if (hasTable && canRemove) removeColumn.loadAhead()
  }, [hasTable, canRemove])
  removeColumn.useWanted(asked !== null, () => {
    notify.error(t.common.needsConnection)
    setAsked(null)
  })

  const remove = (part: string) => {
    if (usesOf(songs, part).length > 0) return setAsked({ part })
    setAddedParts((parts) => parts.filter((name) => name !== part))
    announce(t.lineup.removePart.closed({ part }))
  }
  return { remove, dialog: <removeColumn.Part asked={asked} {...column} /> }
}
