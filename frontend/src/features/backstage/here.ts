import { forgetPicked } from "@/features/backstage/picked-files"

/**
 * What this device remembers of the pictures "Hậu trường": whether some wait here to be sent, and what was seen.
 * Small, because every page loads it. The pictures that wait are in queue.ts.
 */
export const QUEUE = "Lossify.backstage.v1"
const WAITING = "Lossify.backstage.waiting"
export const SEEN = "Lossify.backstage.seen"

/** For a browser that stores nothing: true for this visit. */
let isWaiting = false
const listeners = new Set<() => void>()

/** Is anything in the queue? Only then its code is loaded. */
export function hasWaiting(): boolean {
  try {
    return isWaiting || window.localStorage.getItem(WAITING) !== null
  } catch {
    return isWaiting
  }
}

/** The queue has changed. */
export function setWaiting(now: boolean) {
  isWaiting = now
  try {
    if (now) window.localStorage.setItem(WAITING, "1")
    else window.localStorage.removeItem(WAITING)
  } catch {
    // Storage blocked: `isWaiting` knows.
  }
  for (const listener of listeners) listener()
}

export function onQueueChange(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** After logging out, or when somebody else signs in: what waits here belongs to the person before. */
export function forgetBackstage() {
  forgetPicked()
  if (hasWaiting()) {
    window.indexedDB?.deleteDatabase(QUEUE)
    setWaiting(false)
  }
  try {
    window.localStorage.removeItem(SEEN)
  } catch {
    // Nothing was stored.
  }
}
