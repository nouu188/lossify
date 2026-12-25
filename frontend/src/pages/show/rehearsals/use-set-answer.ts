import {
  asShown,
  rehearsalsApi,
  type Reply,
} from "@/app/api/endpoints/rehearsals"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import type { RehearsalDto, RehearsalReply } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { isConflict, problemMessage } from "@/lib/problem"
import { useTexts } from "@/texts"

/** What an undo goes back to. */
interface Before {
  answer: Reply
  /** Ready once the server has the new answer. */
  undoId: Promise<string>
  /** Takes the message with its Undo away. */
  closeUndo: () => void
}

/**
 * Writes down an answer that somebody gave by voice. It shows at once and can be undone. When it is not saved, the old
 * answer comes back and a message offers to try again.
 */
export function useSetAnswer(
  rehearsal: RehearsalDto,
  nameOf: (memberId: string) => string,
  /** Right before the page changes, at first and when it is undone. */
  onChange: () => void
) {
  const t = useTexts("show")
  const { answers: words } = t.rehearsals
  const dispatch = useAppDispatch()
  const { memberId: meId } = useSession()

  /** `since`: an earlier tap that this one only adds to, so that Undo takes back both. */
  return function setAnswer(
    memberId: string,
    reply: RehearsalReply,
    note = "",
    since?: Before
  ): Before {
    const name = nameOf(memberId)
    const of = {
      sid: rehearsal.spaceId,
      rehearsalId: rehearsal.id,
      memberId,
    }
    const mine = { memberId: meId ?? "", name: nameOf(meId ?? "") }
    onChange()
    const saving = dispatch(
      rehearsalsApi.endpoints.setReply.initiate(
        {
          ...of,
          body: { reply, note, ...asShown(rehearsal) },
          shown: {
            memberId,
            reply,
            note,
            setBy: memberId === meId ? null : mine,
          },
        },
        { track: false }
      )
    ).unwrap()
    since?.closeUndo()
    const before = since ?? {
      answer: rehearsal.replies.find((r) => r.memberId === memberId) ?? null,
      undoId: saving.then((result) => result.undoId),
    }
    // Whoever undoes it hears about a failure. Nobody else is waiting for the id.
    before.undoId.catch(() => {})

    const undo = async () => {
      try {
        const undoId = await before.undoId
        onChange()
        await dispatch(
          rehearsalsApi.endpoints.restoreReply.initiate(
            { ...of, undoId, shown: before.answer },
            { track: false }
          )
        ).unwrap()
      } catch (error) {
        notify.error(
          isConflict(error)
            ? words.changedSince
            : problemMessage(error, words.notUndone)
        )
      }
    }
    const closeUndo = notify.undo(
      words.wrote[reply]({ name, time: note }),
      () => void undo()
    )
    saving.catch((error: unknown) => {
      closeUndo()
      notify.failed(error, words.notSaved({ name }), {
        retry: () => setAnswer(memberId, reply, note, since),
      })
    })
    return { ...before, closeUndo }
  }
}
