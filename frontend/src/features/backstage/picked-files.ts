import type { Print } from "@/pages/show/pictures/camera/taking"

/**
 * What the camera page begins with: pictures that were chosen on another page, a print that somebody takes back, or one
 * that they left without a decision. In a variable, because files do not fit into the history.
 */
export type Picked =
  | { files: File[] }
  /** `hasNoRoom`: nobody asked for it back, but this device could not hold it. */
  | { print: Print; hasNoRoom?: boolean }

interface Waiting {
  spaceId: string
  picked: Picked
}
let waiting: Waiting | null = null
let taker: { spaceId: string; take: (picked: Picked) => void } | null = null

export function pick(spaceId: string, picked: Picked) {
  // The page may be open already: its toast can bring a print back to it.
  if (taker?.spaceId === spaceId) taker.take(picked)
  else waiting = { spaceId, picked }
}
/** It was sent from elsewhere, or somebody else uses this device now. */
export const forgetPicked = () => {
  waiting = null
}
export const hasPicked = (spaceId: string) => waiting?.spaceId === spaceId

/** For the page of the camera: what waits for it, and what still comes. Answers with the way to stop. */
export function takePicked(spaceId: string, take: (picked: Picked) => void) {
  const mine = { spaceId, take }
  taker = mine
  const first = waiting
  if (first?.spaceId === spaceId) {
    waiting = null
    take(first.picked)
  }
  return () => {
    if (taker === mine) taker = null
  }
}

/** A toast that asks about the print that waits here. */
interface Question {
  print: Print
  hide: () => void
  show: () => void
}
let question: Question | null = null

/** Answers with what to call when the toast is gone. */
export function askedAbout(asked: Question) {
  question = asked
  return () => {
    if (question === asked) question = null
  }
}

/**
 * Other pictures fill the screen now. The toast would seem to be about them, and one press would show everybody the ones
 * that nobody sees here. Answers with the way to bring it back.
 */
export function withoutQuestion() {
  const hidden = question
  hidden?.hide()
  return () => {
    const picked = waiting?.picked
    if (hidden && picked && "print" in picked && picked.print === hidden.print)
      hidden.show()
  }
}
