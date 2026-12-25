import { useState, useSyncExternalStore } from "react"

import { hasWaiting, onQueueChange } from "@/features/backstage/here"

/** Something waited here at some time in this visit. Whoever sends it stays: the last answer is still to come. */
export function useHasWaited(): boolean {
  const isWaiting = useSyncExternalStore(onQueueChange, hasWaiting)
  const [hasWaited, setHasWaited] = useState(isWaiting)
  if (isWaiting && !hasWaited) setHasWaited(true)
  return hasWaited
}
