import type { SortSavedDto } from "@/contracts/api"
import { isApiError, mayWorkLater } from "@/lib/problem"
import {
  changeWaiting,
  readWaiting,
  type Answer,
  type Waiting,
} from "@/pages/show/pictures/sort/sort-waiting"
import type { Answers } from "@/pages/show/pictures/sort/sorting"

/** So many answers go together, or those of so long. */
const TOGETHER = 5
const TOGETHER_MS = 5000
const AGAIN_MS = 2000
const AGAIN_MAX_MS = 60_000

/** `answers` of one portion on top of what waits. */
const withThese = (
  all: Waiting,
  portion: string,
  answers: Answers
): Waiting => {
  const known = { ...all[portion] }
  for (const { at, answer } of answers) known[at] = answer
  return { ...all, [portion]: known }
}
/** Without what the server has. What was changed meanwhile stays. */
const withoutThese = (
  all: Waiting,
  portion: string,
  answers: Answers
): Waiting => {
  const { [portion]: known, ...others } = all
  const rest = { ...known }
  for (const { at, answer } of answers) if (rest[at] === answer) delete rest[at]
  return Object.keys(rest).length > 0 ? { ...others, [portion]: rest } : others
}

const listOf = (answers: Record<string, Answer>): Answers =>
  Object.entries(answers).map(([at, answer]) => ({ at: Number(at), answer }))

interface Options {
  spaceId: string
  /** Rejects with an ApiError. `isLeaving`: the page goes away, and nobody waits for the answer. */
  send: (
    portion: string,
    answers: Answers,
    isLeaving: boolean
  ) => Promise<SortSavedDto>
  /** What waits has changed, or whether it can go out. */
  onChange: () => void
}
interface Listeners {
  onSaved: (portion: string, saved: SortSavedDto) => void
  /** The server takes nothing more for this portion: it is gone, or not for them any more. */
  onGone: (portion: string) => void
}

/**
 * The answers on their way to the server. They are kept on this device until it has them, so nothing is lost without a
 * connection or when the page is closed. Each one says how it is and not what changed: sending it twice does no harm.
 */
export function createSortQueue({ spaceId, send, onChange }: Options) {
  let waiting = readWaiting(spaceId)
  let running: Promise<boolean> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  /** How often it failed one after the other. */
  let failures = 0
  /** null: the page is gone, and nothing is tried again by itself. */
  let listeners: Listeners | null = null

  const size = () =>
    Object.values(waiting).reduce(
      (sum, answers) => sum + Object.keys(answers).length,
      0
    )
  /** Here and on this device alike. */
  const change = (step: (all: Waiting) => Waiting) => {
    waiting = step(waiting)
    changeWaiting(spaceId, step)
    onChange()
  }
  const take = (portion: string, sent: Answers) =>
    change((all) => withoutThese(all, portion, sent))
  const later = (ms: number) => {
    clearTimeout(timer)
    if (listeners) timer = setTimeout(() => void flush(), ms)
  }

  /** One request after the other until nothing waits. False: it stopped, and what is left stays. */
  const run = async (): Promise<boolean> => {
    for (;;) {
      const [portion] = Object.keys(waiting)
      if (!portion) return true
      const answers = listOf(waiting[portion])
      try {
        const saved = await send(portion, answers, false)
        failures = 0
        take(portion, answers)
        listeners?.onSaved(portion, saved)
      } catch (error) {
        const status = isApiError(error) ? error.status : null
        // Signed out: the page of the login comes, and the answers go out after it.
        if (status === 401) return false
        // Kept, they would stand in the way of all others for ever.
        if (!mayWorkLater(error)) {
          take(portion, listOf(waiting[portion]))
          listeners?.onGone(portion)
          continue
        }
        failures += 1
        onChange()
        const wait =
          status === 429 && isApiError(error) && error.retryAfter
            ? error.retryAfter * 1000
            : Math.min(AGAIN_MS * 2 ** (failures - 1), AGAIN_MAX_MS)
        later(wait)
        return false
      }
    }
  }
  /** Everything goes out now. False: it did not, and it is tried again by itself. */
  const flush = (): Promise<boolean> => {
    clearTimeout(timer)
    timer = undefined
    running ??= run().finally(() => {
      running = null
    })
    return running
  }

  const onOnline = () => {
    if (size() > 0) void flush()
  }

  return {
    /** From here on it tries again by itself, until the answer is called. */
    start: (heard: Listeners) => {
      listeners = heard
      window.addEventListener("online", onOnline)
      return () => {
        listeners = null
        clearTimeout(timer)
        timer = undefined
        window.removeEventListener("online", onOnline)
      }
    },
    size,
    /** The last try failed, and nothing has gone out since. */
    isHeldUp: () => failures > 0 && size() > 0,
    of: (portion: string): Answers => listOf(waiting[portion] ?? {}),
    add: (portion: string, answers: Answers) => {
      if (answers.length === 0) return
      change((all) => withThese(all, portion, answers))
      // After a failure it has its own time to try again.
      if (failures > 0) return
      if (size() >= TOGETHER) void flush()
      else timer ??= setTimeout(() => void flush(), TOGETHER_MS)
    },
    flush,
    /** The page is hidden or goes away. The browser sends this all the same, also beside a request that is running. */
    leave: () =>
      Promise.allSettled(
        Object.entries(waiting).map(async ([portion, answers]) => {
          const sent = listOf(answers)
          await send(portion, sent, true)
          take(portion, sent)
        })
      ),
  }
}
export type SortQueue = ReturnType<typeof createSortQueue>
