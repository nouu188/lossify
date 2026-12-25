import type { Answers } from "@/pages/show/pictures/sort/sorting"

/**
 * The answers of the sorting page that wait on this device to be sent. Small, because every page looks whether there are
 * some, and signing out takes them away. How they are sent is in sort-queue.ts.
 */
export type Answer = Answers[number]["answer"]
/** Portion → place in it → answer. */
export type Waiting = Record<string, Record<string, Answer>>

const PREFIX = "Lossify.sort.v1."

/** Of this show. */
export function readWaiting(spaceId: string): Waiting {
  try {
    return JSON.parse(
      window.localStorage.getItem(PREFIX + spaceId) ?? "{}"
    ) as Waiting
  } catch {
    return {}
  }
}

/** Changes what is stored, as it is now: another tab may have added to it. */
export function changeWaiting(
  spaceId: string,
  change: (stored: Waiting) => Waiting
) {
  try {
    const next = change(readWaiting(spaceId))
    if (Object.keys(next).length === 0)
      window.localStorage.removeItem(PREFIX + spaceId)
    else window.localStorage.setItem(PREFIX + spaceId, JSON.stringify(next))
  } catch {
    // Blocked or full storage: the answers still wait in memory.
  }
}

/** The shows of which answers wait here. */
export function showsWaiting(): string[] {
  try {
    return Object.keys(window.localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .map((key) => key.slice(PREFIX.length))
  } catch {
    return []
  }
}

/** After logging out: whoever sorts next is somebody else. */
export const forgetSorting = () =>
  showsWaiting().forEach((spaceId) => changeWaiting(spaceId, () => ({})))
