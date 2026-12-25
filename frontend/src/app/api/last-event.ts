import { LAST_EVENT_HEADER } from "@/contracts/constants"

/**
 * A page that opens asks for everything first and listens afterwards. Whether something happened in between, the answers say
 * themselves: each one has the id of the last change when the server began with it.
 */

/** Of all answers since the page was opened, the oldest. null: there is none yet, or they are of more than one start. */
let oldest: string | null = null
let isMixed = false
/** What the first stream began with, and what to do with an answer from before that. */
let stream: { id: string; onOlder: () => void } | null = null
let isFirst = true

const partsOf = (id: string) => id.split("-")
/** Numbers of two starts of the server can not be compared. */
function isOlder(a: string, b: string): boolean {
  const [[startA, a1], [startB, b1]] = [partsOf(a), partsOf(b)]
  return startA !== startB || Number(a1) < Number(b1)
}

export function noteLastEvent(response: Response | undefined) {
  const id = response?.headers.get(LAST_EVENT_HEADER)
  if (!id) return
  if (stream) {
    // It was on its way when the stream began.
    if (!isOlder(id, stream.id)) return
    const { onOlder } = stream
    stream = null
    return onOlder()
  }
  if (!isFirst) return
  if (oldest && partsOf(oldest)[0] !== partsOf(id)[0]) isMixed = true
  if (!oldest || isOlder(id, oldest)) oldest = id
}

/**
 * The first stream of this page begins with this id. True: every answer so far has seen that change. One that comes later
 * and has not calls `onOlder`, once.
 */
export function hasSeenAll(id: string, onOlder: () => void): boolean {
  if (!isFirst) return false
  isFirst = false
  if (!oldest || isMixed || isOlder(oldest, id)) return false
  stream = { id, onOlder }
  return true
}

/** Only for tests: as if the page had just been opened. */
export function forgetEvents() {
  oldest = null
  isMixed = false
  stream = null
  isFirst = true
}
