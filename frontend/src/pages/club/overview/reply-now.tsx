import { useId, useRef } from "react"

import {
  useReplyRehearsalMutation,
  type ShownRehearsal,
} from "@/app/api/endpoints/rehearsals"
import { useSession } from "@/app/session/use-session"
import { ReplyButtons } from "@/components/shared/rehearsal-reply"
import type { RehearsalReply } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** The reader's own answer to a rehearsal, next to the reminder for the others. It leaves once it is given. */
export function ReplyNow({
  rehearsal,
  onInk,
}: {
  rehearsal: ShownRehearsal
  onInk: boolean
}) {
  const { reply: t } = useTexts().shared
  const id = useId()
  const group = useRef<HTMLDivElement>(null)
  const { memberId } = useSession()
  const [send, { isLoading, isSuccess, originalArgs }] =
    useReplyRehearsalMutation()

  const answer = async (reply: RehearsalReply) => {
    if (isLoading || isSuccess || !memberId) return
    try {
      await send({ rehearsal, memberId, reply, note: "" }).unwrap()
      notify.success(t.saved, t.savedMore)
      // These buttons go now. The keyboard stays with what they were about.
      group.current
        ?.closest("section")
        ?.querySelector("h2")
        ?.focus({ preventScroll: true })
    } catch (error) {
      notify.failed(error, t.failed, {
        retry: () => void answer(reply),
      })
    }
  }

  return (
    <div
      ref={group}
      role="group"
      aria-labelledby={id}
      className="grid basis-full gap-2 not-last:mb-3"
    >
      <p id={id} className={onInk ? "font-semibold" : "text-sm"}>
        {t.question}
      </p>
      <ReplyButtons
        // At the tap, also while it is being saved.
        chosen={isLoading || isSuccess ? originalArgs?.reply : undefined}
        onInk={onInk}
        disabled={isLoading || isSuccess}
        onChoose={(reply) => void answer(reply)}
      />
    </div>
  )
}
