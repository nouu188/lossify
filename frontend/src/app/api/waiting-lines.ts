const nothing = () => undefined

/** Sends one after the other what is about the same thing: two quick taps must not arrive the other way round. */
export function turns() {
  const last = new Map<string, Promise<unknown>>()
  return <Answer>(
    key: string,
    send: () => PromiseLike<Answer> | Answer
  ): Promise<Answer> => {
    const sent = (last.get(key) ?? Promise.resolve()).then(send)
    last.set(key, sent.then(nothing, nothing))
    return sent
  }
}

/** Changes something. It also goes on top of what has it already, so doing it twice must be the same. */
type Change<T> = (value: T) => T

/** One thing that is being changed, such as the order of a show. */
interface Line<T> {
  /** The newest that the server has sent. */
  saved: T
  /** When that was. An answer to a question from before it is older, however late it arrives. */
  savedAt: number
  /** What the server has not confirmed yet, oldest first. */
  waiting: Change<T>[]
}

/**
 * For what is on the screen before the server has it. Every answer is shown with the changes on top that are still on
 * their way, and an answer that is older than the last one confirmed is not shown at all: so nothing that somebody has
 * just done goes back for a moment. The changes of one thing are sent one after the other, because each is about what
 * the screen showed.
 */
export function waitingLines<T>() {
  /** Kept here and not in a component: leaving the page does not stop the saving. */
  const lines = new Map<string, Line<T>>()
  const inTurn = turns()
  const shownIn = (line: Line<T>) =>
    line.waiting.reduce((value, change) => {
      try {
        return change(value)
      } catch {
        // It no longer fits, for example because the song is gone. The server decides.
        return value
      }
    }, line.saved)

  return {
    /** What is known of it here, if it has been changed at all. */
    known: (key: string) => lines.get(key)?.saved,

    /** What to show for something that the server sent. `askedAt` null: a copy from here, which says nothing new. */
    shown(key: string, sent: T, askedAt: number | null): T {
      const line = lines.get(key)
      if (!line) return sent
      if (askedAt !== null && askedAt >= line.savedAt) {
        line.saved = sent
        line.savedAt = askedAt
      }
      return shownIn(line)
    },

    /** The same for the answer to a change: from now on whatever was asked for before it is old. */
    confirmed(key: string, sent: T): T {
      const line = lines.get(key) ?? {
        saved: sent,
        savedAt: 0,
        waiting: [],
      }
      line.saved = sent
      line.savedAt = performance.now()
      lines.set(key, line)
      return shownIn(line)
    },

    /**
     * Shows a change at once and sends it after those before it. `savedIn` finds in the answer what the server has now;
     * undefined when it refused, and then only this change goes.
     */
    async change<Answer>(
      key: string,
      {
        now,
        change,
        send,
        savedIn,
        show,
      }: {
        /** As it is on the page. */
        now: T
        change: Change<T>
        send: () => PromiseLike<Answer> | Answer
        savedIn: (answer: Answer) => T | undefined
        show: (value: T) => void
      }
    ): Promise<Answer> {
      const line = lines.get(key) ?? {
        saved: now,
        savedAt: 0,
        waiting: [],
      }
      if (line.waiting.length === 0) line.saved = now
      lines.set(key, line)
      line.waiting.push(change)
      show(shownIn(line))
      let saved: T | undefined
      try {
        const answer = await inTurn(key, send)
        saved = savedIn(answer)
        return answer
      } finally {
        line.waiting = line.waiting.filter((other) => other !== change)
        if (saved !== undefined) {
          line.saved = saved
          line.savedAt = performance.now()
        }
        show(shownIn(line))
      }
    },
  }
}
