import { useRef, useState, type ReactNode } from "react"

import { useDeleteRehearsalMutation } from "@/app/api/endpoints/rehearsals"
import { useSession } from "@/app/session/use-session"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { toast } from "@/lib/toasts"
import type {
  RehearsalDto,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { canShare } from "@/lib/clipboard"
import { notify } from "@/lib/notify"
import { isBecause, isRefusal } from "@/lib/problem"
import { sendLabel, sendMessage } from "@/lib/send-message"
import {
  cancellationMessage,
  chatMessage,
  type MessageContext,
} from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

/** People are called to it and it has not begun, so somebody has to hear when it is off. */
const isExpected = (r: RehearsalDto) =>
  Date.parse(r.startsAt) > Date.now() && r.calledMemberIds.length > 0

/** Nobody can cancel what has been: that is only taken off the list. The words: `t.rehearsals.removal`. */
export const removalOf = (r: Pick<RehearsalDto, "endsAt">, now = Date.now()) =>
  Date.parse(r.endsAt) > now ? "cancel" : "delete"

/**
 * What a coordinator does with a booked rehearsal besides editing it. Render `dialog` once.
 * Cancelling asks first only when people are expecting it, because their answers cannot be brought back.
 */
export function useRehearsalActions({
  space,
  songById,
  memberById,
  onDeleted,
  landing,
}: {
  space: SpaceDto
  songById: Map<string, SongDto>
  memberById: Map<string, SpaceMemberDto>
  onDeleted?: () => void
  /** In a list: where the keyboard goes on when the row and its menu are gone. */
  landing?: () => HTMLElement | null
}) {
  const t = useTexts("show")
  const format = useFormat()
  const [deleteRehearsal, { isLoading: deleting }] =
    useDeleteRehearsalMutation()
  const [asking, setAsking] = useState<RehearsalDto | null>(null)
  /** The button that opened the dialog goes with the rehearsal. */
  const isGone = useRef(false)

  const { memberId: meId } = useSession()
  const about: MessageContext = {
    meId,
    isManager: space.canManage,
    format,
    showName: space.name,
    songById,
    memberById,
  }
  const messageFor = (r: RehearsalDto, previous?: RehearsalDto["previous"]) =>
    chatMessage(t, r, about, previous)

  const remove = async (r: RehearsalDto) => {
    const cancelled = cancellationMessage(t, r, about)
    const words = t.rehearsals.removal[removalOf(r)]
    try {
      await deleteRehearsal({ sid: space.id, rehearsalId: r.id }).unwrap()
    } catch (error) {
      // Only this says that somebody else was faster. After any other no, the rehearsal still stands.
      if (!isBecause(error, "rehearsal/not-here")) {
        if (isRefusal(error)) setAsking(null)
        notify.failed(error, words.failed, {
          retry: () => void remove(r),
        })
        return
      }
    }
    isGone.current = true
    setAsking(null)
    const title = words.done(format.dayOf(r.startsAt))
    if (!isExpected(r)) notify.success(title)
    else {
      const id = toast.add({
        title,
        type: "success",
        // The message cannot be had anywhere else once the rehearsal is gone, so it waits to be closed.
        timeout: 0,
        actionProps: {
          children: sendLabel(t.shared.send.cancellation),
          onClick: () => {
            toast.close(id)
            void sendMessage(cancelled)
          },
        },
      })
    }
    onDeleted?.()
    // One that is over goes without a dialog. With one the focus comes here when that has closed.
    landing?.()?.focus({ preventScroll: true })
  }

  const requestDelete = (r: RehearsalDto) => {
    isGone.current = false
    if (isExpected(r)) setAsking(r)
    else void remove(r)
  }

  const dialog: ReactNode = asking && (
    <ConfirmDialog
      open
      finalFocus={() => (isGone.current && landing?.()) || null}
      onOpenChange={(open) => !open && setAsking(null)}
      title={t.rehearsals.cancelQuestion(format.dayOf(asking.startsAt))}
      description={t.rehearsals.cancelText({
        people: asking.calledMemberIds.length,
        share: canShare(),
      })}
      confirmLabel={t.rehearsals.removal.cancel.action}
      cancelLabel={t.common.keepIt}
      destructive
      pending={deleting}
      onConfirm={() => void remove(asking)}
    />
  )

  return {
    messageFor,
    requestDelete,
    deleting,
    dialog,
  }
}
