import { useSyncExternalStore } from "react"

import { SEEN } from "@/features/backstage/here"

/**
 * How far somebody has looked at the pictures of a show, only on this device: nobody is told who has looked at what.
 * Show → `addedAt` of the latest picture of others that was shown here.
 */
type Seen = Record<string, string>

const MOST_SHOWS = 20
/** Before the first look: new is what came in the last day. */
const DAY = 86_400_000

const listeners = new Set<() => void>()
const read = () => {
  try {
    return window.localStorage.getItem(SEEN) ?? "{}"
  } catch {
    return "{}"
  }
}
const parse = (text: string): Seen => {
  try {
    return JSON.parse(text) as Seen
  } catch {
    return {}
  }
}

/** The show that was looked at last stands at the end, and the first ones go. */
export function withSeen(seen: Seen, spaceId: string, addedAt: string): Seen {
  const { [spaceId]: before = "", ...others } = seen
  if (before >= addedAt) return seen
  return Object.fromEntries(
    [...Object.entries(others), [spaceId, addedAt]].slice(-MOST_SHOWS)
  ) as Seen
}

export function markSeen(spaceId: string, addedAt: string | null) {
  if (addedAt === null) return
  const seen = parse(read())
  const next = withSeen(seen, spaceId, addedAt)
  if (next === seen) return
  try {
    window.localStorage.setItem(SEEN, JSON.stringify(next))
  } catch {
    // Storage blocked: they stay new.
  }
  for (const listener of listeners) listener()
}

interface MaybeNew {
  addedAt: string | null
  isOwn: boolean
}
/** Those of others that came after `until`, in the order in which they came: whoever stops half way has seen the first. */
export const newOnes = <T extends MaybeNew>(
  pictures: readonly T[],
  until: string | undefined,
  now = Date.now()
): T[] => {
  const from = until ?? new Date(now - DAY).toISOString()
  return pictures
    .filter(
      ({ addedAt, isOwn }) => !isOwn && addedAt !== null && addedAt > from
    )
    .sort((a, b) => a.addedAt!.localeCompare(b.addedAt!))
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}
/** `addedAt` of the latest one that was shown here. undefined: none yet. */
export const useSeenUntil = (spaceId: string): string | undefined =>
  parse(useSyncExternalStore(subscribe, read))[spaceId]
