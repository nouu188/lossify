import { useRef, useState, type ReactNode } from "react"

import {
  useCancelPollMutation,
  useKeepTimeMutation,
} from "@/app/api/endpoints/rehearsal-polls"
import { useSession } from "@/app/session/use-session"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { toast } from "@/lib/toasts"
import type {
  RehearsalDto,
  RehearsalPollDto,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { canShare } from "@/lib/clipboard"
import { chatLinks } from "@/lib/chat-links"
import { buildPollReminder } from "@/lib/chat-messages"
import { landOn } from "@/lib/land-on"
import { notify } from "@/lib/notify"
import {
  othersWhoAnswered,
  pollNameInside,
  pollNameSent,
  silentIn,
} from "@/lib/polls"
import { isBecause, isRefusal } from "@/lib/problem"
import { sendLabel, sendMessage } from "@/lib/send-message"
import {
  namesOf,
  pollCancellation,
  pollMessage,
  type MessageContext,
} from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"
import type { Send } from "@/texts/values"

/** What whoever runs a rehearsal does while its time is being chosen, besides setting it. Render `dialog` once. */
export function usePollActions({
  space,
  songById,
  memberById,
  onCancelled,
  landing,
}: {
  space: SpaceDto
  songById: Map<string, SongDto>
  memberById: Map<string, SpaceMemberDto>
  /** On a page that is about this one rehearsal. */
  onCancelled?: () => void
  /** In a list: where the keyboard goes on when the row is gone. */
  landing?: () => HTMLElement | null
}) {
  const t = useTexts("show")
  const words = t.polls
  const format = useFormat()
  const { memberId: meId } = useSession()
  const [cancel, { isLoading: cancelling }] = useCancelPollMutation()
  const [keep, { isLoading: isKeeping }] = useKeepTimeMutation()
  const [asking, setAsking] = useState<RehearsalPollDto | null>(null)
  const [keeping, setKeeping] = useState<{
    rehearsal: RehearsalDto
    poll: RehearsalPollDto
  } | null>(null)
  /** Where the keyboard goes on: the button that opened the dialog goes with what it did. */
  const goOnAt = useRef<HTMLElement>(null)

  const about: MessageContext = {
    meId,
    isManager: space.canManage,
    format,
    showName: space.name,
    songById,
    memberById,
  }
  /** `present`: the rehearsal, when it has a time already. */
  const messageFor = (poll: RehearsalPollDto, present?: RehearsalDto) =>
    pollMessage(t, poll, about, present)
  /** null: everybody but the reader has said something. */
  const reminderFor = (poll: RehearsalPollDto) => {
    const silent = silentIn(poll).filter((id) => id !== meId)
    return silent.length === 0
      ? null
      : buildPollReminder(t, {
          names: namesOf(t, silent, memberById),
          showName: space.name,
          name: pollNameSent(t, poll),
          link: chatLinks.rehearsal(space.id, poll.id),
        })
  }

  /** It cannot be had anywhere else afterwards, so it waits to be closed. */
  const offer = (title: string, message: string, what: Send) => {
    const id: string = toast.add({
      title,
      type: "success",
      timeout: 0,
      actionProps: {
        children: sendLabel(what),
        onClick: () => {
          toast.close(id)
          void sendMessage(message)
        },
      },
    })
  }

  const remove = async (poll: RehearsalPollDto) => {
    try {
      await cancel({ sid: space.id, id: poll.id }).unwrap()
    } catch (error) {
      // Only this says that somebody else was faster.
      if (!isBecause(error, "rehearsal/not-here")) {
        if (isRefusal(error) || isBecause(error, "poll/set-already"))
          setAsking(null)
        notify.failed(error, t.rehearsals.removal.cancel.failed, {
          retry: () => void remove(poll),
        })
        return
      }
    }
    goOnAt.current = landing?.() ?? null
    setAsking(null)
    onCancelled?.()
    const title = words.cancelled({
      name: pollNameInside(t, poll),
      isAll: poll.fullCast,
    })
    if (poll.calledMemberIds.length === 0) notify.success(title)
    else
      offer(title, pollCancellation(t, poll, about), t.shared.send.cancellation)
  }

  const keepTime = async (r: RehearsalDto, poll: RehearsalPollDto) => {
    try {
      await keep({ sid: space.id, id: poll.id }).unwrap()
    } catch (error) {
      notify.failed(error, words.again.notKept, {
        retry: () => void keepTime(r, poll),
      })
      return
    }
    goOnAt.current = document.getElementById(`rehearsal-${r.id}`)
    setKeeping(null)
    landOn(goOnAt.current)
    // Everybody knows that it was open, or only whoever had suggested another time.
    if (poll.state === "open")
      offer(
        words.again.kept,
        t.copied.poll.timeKept({
          show: space.name,
          when: format.when(r.startsAt, r.endsAt),
          place: r.location,
        }),
        t.shared.send.keptTime
      )
    else notify.success(words.again.kept)
  }

  const cancelDialog = asking && (
    <ConfirmDialog
      open
      finalFocus={() => goOnAt.current}
      onOpenChange={(open) => !open && setAsking(null)}
      title={words.cancelQuestion({
        name: pollNameInside(t, asking),
        isAll: asking.fullCast,
      })}
      description={
        asking.calledMemberIds.length > 0 &&
        t.rehearsals.cancelText({
          people: asking.calledMemberIds.length,
          share: canShare(),
        })
      }
      confirmLabel={t.rehearsals.removal.cancel.action}
      cancelLabel={t.common.keepIt}
      destructive
      pending={cancelling}
      onConfirm={() => void remove(asking)}
    />
  )
  const keepDialog = keeping && (
    <ConfirmDialog
      open
      finalFocus={() => goOnAt.current}
      onOpenChange={(open) => !open && setKeeping(null)}
      title={words.again.keepQuestion({
        when: format.when(keeping.rehearsal.startsAt, keeping.rehearsal.endsAt),
      })}
      description={words.again.keepText(othersWhoAnswered(keeping.poll, meId))}
      confirmLabel={words.again.keep}
      cancelLabel={words.again.chooseOn}
      pending={isKeeping}
      onConfirm={() => void keepTime(keeping.rehearsal, keeping.poll)}
    />
  )
  const dialog: ReactNode = cancelDialog || keepDialog

  return {
    messageFor,
    reminderFor,
    requestCancel: (poll: RehearsalPollDto) => {
      goOnAt.current = null
      setAsking(poll)
    },
    cancelling,
    /** One press, unless answers of others go with it. */
    requestKeep: (rehearsal: RehearsalDto, poll: RehearsalPollDto) => {
      goOnAt.current = null
      if (poll.state === "open" && othersWhoAnswered(poll, meId) > 0)
        setKeeping({ rehearsal, poll })
      else void keepTime(rehearsal, poll)
    },
    dialog,
  }
}
