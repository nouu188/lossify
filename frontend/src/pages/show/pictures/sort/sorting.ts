import type { PortionPictureDto, SaveSortInput } from "@/contracts/api"
import { SORT, type SortAnswer } from "@/contracts/constants"

/** So many in a row that do not load are the network, and not the pictures. */
const LOST_IN_A_ROW = 3

export interface Item extends Omit<PortionPictureDto, "answer"> {
  answer: SortAnswer | null
  /** It did not load, and nothing has loaded since: perhaps it was the network. Not told to the server yet. */
  isDoubtful?: boolean
}
/** One person going through the pictures they were given. Pure: every step makes a new one. */
export interface Sorting {
  items: readonly Item[]
  /** The picture on the screen, as an index in `items`. null: they are through. */
  now: number | null
  /** Pictures that did not load, one after the other. */
  lostInARow: number
}
export type Answers = SaveSortInput["answers"]

const isChosen = ({ answer }: Item) => answer === "choose" || answer === "best"
const isSeen = (item: Item) => isChosen(item) || item.answer === "skip"
const firstOpen = (items: readonly Item[]): number | null => {
  const at = items.findIndex(({ answer }) => answer === null)
  return at === -1 ? null : at
}
const withAnswer = (
  items: readonly Item[],
  index: number,
  change: Pick<Item, "answer" | "isDoubtful">
) =>
  items.map((item, i) =>
    i === index ? { ...item, isDoubtful: undefined, ...change } : item
  )

/** `waiting`: answers of an earlier visit that the server does not have yet. */
export function begin(
  portion: readonly PortionPictureDto[],
  waiting: Answers = []
): Sorting {
  const items = portion.map((item) => ({
    ...item,
    answer:
      waiting.find(({ at }) => at === item.at)?.answer ??
      (item.answer as SortAnswer | null),
  }))
  return { items, now: firstOpen(items), lostInARow: 0 }
}

/** On to the first one that is still open. One of the best that is chosen again stays one of the best. */
export function decide(state: Sorting, choice: "skip" | "choose"): Sorting {
  const { items, now } = state
  if (now === null) return state
  const isStillBest = choice === "choose" && items[now].answer === "best"
  const after = withAnswer(items, now, {
    answer: isStillBest ? "best" : choice,
  })
  return { ...state, items: after, now: firstOpen(after) }
}

/** The last one before this that somebody has looked at. null: there is none. */
export function before({ items, now }: Sorting): number | null {
  const at = items.slice(0, now ?? items.length).findLastIndex(isSeen)
  return at === -1 ? null : at
}
export function back(state: Sorting): Sorting {
  const now = before(state)
  return now === null ? state : { ...state, now }
}

/** The picture on the screen did not load, also not the second time. */
export function lose(state: Sorting): Sorting {
  const { items, now, lostInARow } = state
  if (now === null) return state
  // One that has an answer has loaded once. It keeps it.
  const after = isSeen(items[now])
    ? items
    : withAnswer(items, now, { answer: "failed", isDoubtful: true })
  return { items: after, now: firstOpen(after), lostInARow: lostInARow + 1 }
}
export const isStuck = ({ lostInARow }: Sorting) => lostInARow >= LOST_IN_A_ROW

/** Something loaded: the ones before it that did not are lost by themselves. */
export function arrive(state: Sorting): Sorting {
  const { items, lostInARow } = state
  if (lostInARow === 0 && !items.some(({ isDoubtful }) => isDoubtful))
    return state
  return {
    ...state,
    items: items.map((item) => ({ ...item, isDoubtful: undefined })),
    lostInARow: 0,
  }
}

/** "Try again": the ones that nobody was told about are open again. */
export function again(state: Sorting): Sorting {
  const items = state.items.map((item) =>
    item.isDoubtful ? { ...item, answer: null, isDoubtful: undefined } : item
  )
  return { items, now: firstOpen(items), lostInARow: 0 }
}

/** Marks one of the chosen ones as one of the best, or takes the mark away. */
export function mark(state: Sorting, at: number): Sorting {
  const index = state.items.findIndex((item) => item.at === at)
  const item = state.items[index]
  if (!item || !isChosen(item)) return state
  if (item.answer === "choose" && isFull(state)) return state
  const answer = item.answer === "best" ? "choose" : "best"
  return { ...state, items: withAnswer(state.items, index, { answer }) }
}
export const isFull = ({ items }: Sorting) =>
  items.filter(({ answer }) => answer === "best").length >= SORT.best

/** What the server has to hear after a step. */
export const newAnswers = (from: Sorting, to: Sorting): Answers =>
  to.items.flatMap(({ at, answer, isDoubtful }, i) => {
    const was = from.items[i]
    const isSame = was.answer === answer && was.isDoubtful === isDoubtful
    return answer === null || isDoubtful || isSame ? [] : [{ at, answer }]
  })

export const countOf = ({ items }: Sorting) => ({
  left: items.filter(({ answer }) => answer === null).length,
  seen: items.filter(isSeen).length,
  lost: items.filter(({ answer }) => answer === "failed").length,
})
export const chosenOf = ({ items }: Sorting) => items.filter(isChosen)
