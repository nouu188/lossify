import {
  answerTimes,
  type TimeAnswer,
} from "@/app/api/endpoints/rehearsal-polls"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import type { RehearsalPollDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import type { ApiError } from "@/lib/problem"
import { useTexts } from "@/texts"

/**
 * Answers times of a poll: the reader's own, or for a `person` who gave them by voice. They show at once. A failure says
 * itself and offers to try again.
 */
export function useAnswerTimes(
  poll: RehearsalPollDto,
  person?: { memberId: string; name: string }
) {
  const t = useTexts()
  const dispatch = useAppDispatch()
  const { me, memberId } = useSession()
  const self = { memberId: memberId ?? "", name: me?.user.name ?? "" }
  const isOwn = !person || person.memberId === self.memberId
  return async function answer(answers: TimeAnswer[]): Promise<void> {
    if (answers.length === 0) return
    const { error, isLast } = await dispatch(
      answerTimes(poll, person ?? self, answers, isOwn ? null : self)
    )
    if (error === undefined) return
    // Whatever has been said about a time since then counts, and says for itself how it went.
    const left = answers.filter(({ timeId }) => isLast(timeId))
    if (left.length === 0) return
    const { problem } = error as ApiError
    if (problem?.code === "poll/time-gone") {
      // Nothing of the request was saved, and only one of its times is gone.
      const { times } = problem.current as RehearsalPollDto
      const still = left.filter(({ timeId }) =>
        times.some((time) => time.id === timeId)
      )
      if (still.length > 0 && still.length < left.length) return answer(still)
    }
    notify.failed(error, t.shared.reply.failed, {
      retry: () => void answer(left),
    })
  }
}
