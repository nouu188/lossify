import type {
  PollAnswerDto,
  PollTimeDto,
  RehearsalPollDto,
  RehearsalReply,
} from "@/contracts/api"

/** What somebody says about one time. `reply` null: they take their answer back. */
export type SaidAnswer = Omit<PollAnswerDto, "reply"> & {
  reply: RehearsalReply | null
}

const answerIn = (time: PollTimeDto, memberId: string) =>
  time.answers.find((answer) => answer.memberId === memberId)

/** The answer that a time has now, in the form that puts it back. */
export const saidIn = (
  time: PollTimeDto,
  person: Pick<PollAnswerDto, "memberId" | "name">
): SaidAnswer =>
  answerIn(time, person.memberId) ?? { ...person, reply: null, setBy: null }

/** The poll as it is once `said` is stored. Doing it twice is the same. */
export function withAnswer(
  poll: RehearsalPollDto,
  timeId: string,
  said: SaidAnswer
): RehearsalPollDto {
  const { reply } = said
  return {
    ...poll,
    times: poll.times.map((time) => {
      const before = answerIn(time, said.memberId)
      if (time.id !== timeId || (!before && !reply)) return time
      const counts = time.counts && { ...time.counts }
      if (counts) {
        counts[before?.reply ?? "none"]--
        counts[reply ?? "none"]++
      }
      return {
        ...time,
        answers: [
          ...time.answers.filter((answer) => answer !== before),
          ...(reply ? [{ ...said, reply }] : []),
        ],
        counts,
        // Somebody needed can set a time for as long as nobody is missing. When it may be set anew the server says.
        canSet:
          time.canSet &&
          (poll.canManage || (counts?.no === 0 && counts.none === 0)),
      }
    }),
  }
}

/** An answer that the server has not confirmed yet. */
interface Line {
  said: SaidAnswer
  /** What the server has as long as this one is not stored. */
  before: SaidAnswer
  /** Ends with its request, however that goes. */
  done: Promise<unknown>
}

/**
 * Answers on their way to the server, by time and person. Every list that is read meanwhile goes through `withWaiting`, so
 * it never takes a tap back.
 */
const waiting = new Map<string, Line>()
/** The last word about each, also after it was stored: "Try again" must not take back what was said since. */
const latest = new Map<string, Line>()

export const withWaiting = (poll: RehearsalPollDto): RehearsalPollDto =>
  [...waiting].reduce((shown, [key, { said }]) => {
    const time = poll.times.find(
      (time) => key === lineKey(time.id, said.memberId)
    )
    return time ? withAnswer(shown, time.id, said) : shown
  }, poll)

const lineKey = (timeId: string, memberId: string) => `${timeId} ${memberId}`

/** Notes answers that are about to be sent. */
export function say(
  poll: RehearsalPollDto,
  answers: { timeId: string; said: SaidAnswer }[],
  done: Promise<unknown>
) {
  const mine = answers.map(({ timeId, said }) => {
    const key = lineKey(timeId, said.memberId)
    const earlier = waiting.get(key)
    const time = poll.times.find((time) => time.id === timeId)
    const line: Line = {
      said,
      before: earlier?.before ?? (time ? saidIn(time, said) : said),
      done,
    }
    waiting.set(key, line)
    latest.set(key, line)
    return { key, timeId, line, earlier }
  })
  return {
    /** What was said about the same times and is still on its way. It has to arrive first, or it would be stored last. */
    earlier: Promise.all(mine.map(({ earlier }) => earlier?.done)),
    /** They are stored. Whatever was said about the same times since then falls back to these when it is refused. */
    stored: () => {
      for (const { key, line } of mine) {
        const now = waiting.get(key)
        if (now && now !== line) now.before = line.said
      }
    },
    /** They no longer wait. Answers with what each time goes back to, where nothing has been said since. */
    forget: () =>
      mine.flatMap(({ key, timeId, line }) => {
        if (waiting.get(key) !== line) return []
        waiting.delete(key)
        return { timeId, said: line.before }
      }),
    /** Nobody has said anything else about this time since. */
    isLast: (timeId: string) =>
      mine.some((m) => m.timeId === timeId && latest.get(m.key) === m.line),
  }
}
