import { useRef } from "react"

import { useDeleteReplyNoteMutation } from "@/app/api/endpoints/rehearsals"
import { PendingButton } from "@/components/shared/pending-button"
import type { RehearsalDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** The reader's own reason, once they can't change their answer any more. They can still take their words back. */
export function OwnNote({
  rehearsal,
  memberId,
}: {
  rehearsal: RehearsalDto
  memberId: string
}) {
  const { ownNote: words } = useTexts("show").rehearsals
  const box = useRef<HTMLDivElement>(null)
  const [deleteNote, { isLoading }] = useDeleteReplyNoteMutation()
  const mine = rehearsal.replies.find((r) => r.memberId === memberId)
  // What somebody else wrote down for them is only a time.
  if (!mine?.note || mine.setBy) return null

  const remove = async () => {
    const heading = box.current?.closest("li")?.querySelector("h3")
    try {
      await deleteNote(rehearsal).unwrap()
      notify.success(words.deleted)
      // The button goes with the note.
      heading?.focus({ preventScroll: true })
    } catch (error) {
      notify.failed(error, words.failed, { retry: () => void remove() })
    }
  }
  return (
    <div ref={box} className="mt-2 flex flex-wrap items-center gap-x-4">
      <p className="text-pretty wrap-anywhere">
        {words.said({ note: mine.note })}
      </p>
      <PendingButton
        variant="ghost"
        size="sm"
        className="-ml-2 px-2"
        pending={isLoading}
        onClick={() => void remove()}
      >
        {words.delete}
      </PendingButton>
    </div>
  )
}
