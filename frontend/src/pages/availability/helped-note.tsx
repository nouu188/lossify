import { useId } from "react"
import { Link } from "react-router-dom"

import { useAgreeFreeTimeMutation } from "@/app/api/endpoints/availability"
import { useSession } from "@/app/session/use-session"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import type { FreeTimeHelpDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { writerName } from "@/lib/names"
import { notify } from "@/lib/notify"
import { helpedDays } from "@/pages/availability/helped-days"
import { useTexts } from "@/texts"

/** On Home. Nobody agrees to what they cannot see: with more than this to read, the note only leads to the board. */
const DAYS_ON_HOME = 6

/**
 * To the person themselves: who has changed their free time, and which times. On Home it leads to the board; above the
 * board, where all days are named, it has the way back (`onPutBack`).
 */
export function HelpedNote({
  help,
  onHome = false,
  onAgreed,
  onPutBack,
  isPuttingBack = false,
  isSaving = false,
}: {
  help: FreeTimeHelpDto
  onHome?: boolean
  /** The note is gone then, so somebody else has to say it aloud. */
  onAgreed?: () => void
  onPutBack?: () => void
  isPuttingBack?: boolean
  /** The board has changes on their way, so what is written here is about to change. */
  isSaving?: boolean
}) {
  const t = useTexts()
  const words = t.freeTime.helped
  const format = useFormat()
  const { workspaceId } = useSession()
  const id = useId()
  const [agree, { isLoading, isSuccess, originalArgs }] =
    useAgreeFreeTimeMutation()

  // Gone with the tap. It is back if that did not work, or if somebody has changed something again.
  if ((isLoading || isSuccess) && originalArgs?.body.at === help.at) return null

  const added = helpedDays(help.added, format)
  const removed = helpedDays(help.removed, format)
  const count = [...added, ...removed].flatMap(({ days }) => days).length
  const showsAll = !onHome || count <= DAYS_ON_HOME
  const lines = showsAll
    ? [...added.map(words.added), ...removed.map(words.removed)]
    : []

  const sayRight = async () => {
    try {
      await agree({ wid: workspaceId ?? "", body: { at: help.at } }).unwrap()
      onAgreed?.()
    } catch (error) {
      notify.failed(error, t.freeTime.notSaved({ name: null }), {
        retry: () => void sayRight(),
      })
    }
  }

  return (
    <div className="rounded-xl bg-muted p-4">
      <p id={id} className="font-semibold text-pretty wrap-anywhere">
        {words.note({
          by: help.by.map((writer) => writerName(t, writer)),
          changed: help.removed.length > 0,
        })}
      </p>
      {lines.map((line) => (
        <p key={line} className="mt-1 text-sm text-pretty wrap-anywhere">
          {line}
        </p>
      ))}
      <div className="mt-3 flex flex-wrap gap-2">
        {showsAll && (
          <Button
            variant="outline"
            size="sm"
            className="bg-background"
            aria-describedby={id}
            onClick={() => void sayRight()}
          >
            {words.right}
          </Button>
        )}
        {onHome && (
          <Button
            variant={showsAll ? "ghost" : "outline"}
            size="sm"
            className={showsAll ? undefined : "bg-background"}
            nativeButton={false}
            aria-describedby={id}
            render={<Link to="/app/me#free-time" />}
          >
            {words.review}
          </Button>
        )}
        {onPutBack && (
          <PendingButton
            variant="ghost"
            size="sm"
            aria-describedby={id}
            pending={isPuttingBack}
            blocked={isSaving}
            onClick={onPutBack}
          >
            {t.freeTime.fill.putBack}
          </PendingButton>
        )}
      </div>
    </div>
  )
}
