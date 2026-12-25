import { saveGear } from "@/app/api/endpoints/gear"
import { withAnswer, withTaken, type ShownShow } from "@/app/api/gear-changes"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import type { GearAnswer as Answer } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** Saves the reader's own answer about one thing. True once it is saved. A failure says itself and offers to try again. */
export function useAnswerGear({
  id: sid,
  eventAt,
}: Pick<ShownShow, "id" | "eventAt">) {
  const t = useTexts()
  const dispatch = useAppDispatch()
  const { memberId } = useSession()
  /** `isTaking`: they are not down for it yet. */
  return async function answerGear(
    thing: string,
    answer: Answer,
    isTaking = false
  ): Promise<boolean> {
    const me = memberId ?? ""
    try {
      await dispatch(
        saveGear(
          sid,
          { method: "PUT", path: "/me", body: { thing, answer, eventAt } },
          isTaking ? withTaken(thing, me) : withAnswer(thing, me, answer, null)
        )
      )
      return true
    } catch (error) {
      notify.failed(error, t.shared.reply.failed, {
        retry: () => void answerGear(thing, answer, isTaking),
      })
      return false
    }
  }
}
