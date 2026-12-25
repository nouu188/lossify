import type { RefObject } from "react"

import {
  useGetPartNamesQuery,
  useNamePartsMutation,
} from "@/app/api/endpoints/workspace"
import { PendingButton } from "@/components/shared/pending-button"
import type { NamedPartsDto, PartNameDto } from "@/contracts/api"
import type { Language } from "@/contracts/language"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { notify } from "@/lib/notify"
import { useLanguage, useTexts } from "@/texts"

const NONE: PartNameDto[] = []

/**
 * One button that gives the first parts of the club the names of the reader's language, everywhere in the club. Only
 * there while something in the club still has a name of the other one.
 */
export function PartNames({
  wid,
  whenSaved,
  heading,
}: {
  wid: string
  /** The list is sent whole after each change. A list on its way would bring the old names back. */
  whenSaved: () => Promise<void>
  /** The keyboard goes on from here when the button has done its work and is gone. */
  heading: RefObject<HTMLElement | null>
}) {
  const { settings } = useTexts("club")
  const t = settings.parts.names
  const language = useLanguage()
  const { currentData: names = NONE } = useGetPartNamesQuery({ wid, language })
  const [rename, { isLoading }] = useNamePartsMutation()
  useFocusAfterRemoval(names.length, heading)

  const back = async (from: Language, only: NamedPartsDto["undoable"]) => {
    // The button that was pressed goes away with its message.
    heading.current?.focus({ preventScroll: true })
    try {
      await whenSaved()
      await rename({
        wid,
        language: from === "vi" ? "en" : "vi",
        only,
      }).unwrap()
    } catch (error) {
      notify.failed(error, t.failed, {
        retry: () => void back(from, only),
      })
    }
  }
  const start = async () => {
    try {
      await whenSaved()
      const { undoable, changed } = await rename({ wid, language }).unwrap()
      if (undoable.length > 0)
        notify.undo(t.done, () => void back(language, undoable))
      else if (changed) notify.success(t.done)
    } catch (error) {
      notify.failed(error, t.failed, {
        retry: () => void start(),
      })
    }
  }

  if (names.length === 0) return null
  // Each new name once: the club may have the same part under two old ones.
  const joining = names.filter(
    (name, i) => name.joins && names.findIndex((n) => n.to === name.to) === i
  )
  return (
    <div className="mt-6 grid justify-items-start gap-3 border-t pt-5">
      <p id="part-names" className="text-sm text-pretty text-muted-foreground">
        {t.text({ names })}
        {joining.length > 0 && ` ${t.joining({ names: joining })}`}
      </p>
      <PendingButton
        variant="outline"
        aria-describedby="part-names"
        pending={isLoading}
        onClick={() => void start()}
      >
        {t.use}
      </PendingButton>
    </div>
  )
}
