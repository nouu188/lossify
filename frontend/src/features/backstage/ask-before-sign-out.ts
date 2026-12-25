import { hasWaiting } from "@/features/backstage/here"

export interface SignOutAsked {
  /** How many pictures would be lost. */
  count: number
  answer: (goes: boolean) => void
}

let asked: SignOutAsked | null = null
const listeners = new Set<() => void>()
const set = (next: SignOutAsked | null) => {
  asked = next
  for (const listener of listeners) listener()
}
export const whatIsAsked = () => asked
export function onAsked(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Signing out deletes the pictures that wait here. False: the person would rather stay. */
export async function maySignOut(): Promise<boolean> {
  if (!hasWaiting()) return true
  const count = await import("@/features/backstage/queue")
    .then(({ countHeld }) => countHeld())
    // Nothing can be read, so nothing can be saved by staying.
    .catch(() => 0)
  if (count === 0) return true
  return new Promise((resolve) =>
    set({
      count,
      answer: (goes) => {
        set(null)
        resolve(goes)
      },
    })
  )
}
