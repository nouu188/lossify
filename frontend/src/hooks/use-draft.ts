import { useEffect, useState } from "react"

import { personHere } from "@/lib/person-here"

const PREFIX = "Lossify.draft."

/** Each person has their own: a tab outlives a change of account in another one. */
function storageKey(key: string) {
  const person = personHere()
  return person ? `${PREFIX}${person}.${key}` : `${PREFIX}${key}`
}

/** The draft stored under `key`, or null. Storage blocked or corrupt: null. */
export function readDraft<T>(key: string | null): T | null {
  if (!key) return null
  try {
    const raw = window.sessionStorage.getItem(storageKey(key))
    return raw === null ? null : (JSON.parse(raw) as T)
  } catch {
    return null
  }
}

function writeSerialized(key: string, serialized: string): void {
  try {
    window.sessionStorage.setItem(storageKey(key), serialized)
  } catch {
    // Storage is optional.
  }
}

/** Stores `value` under `key`. Callers decide when a form is dirty; this only writes. */
export function writeDraft<T>(key: string | null, value: T): void {
  if (key) writeSerialized(key, JSON.stringify(value))
}

/** Removes the draft under `key` (after a save, or when the user cancels). */
export function discardDraft(key: string | null): void {
  if (!key) return
  try {
    window.sessionStorage.removeItem(storageKey(key))
  } catch {
    // Storage is optional.
  }
}

/** Removes every draft (called on logout). */
export function clearDrafts() {
  try {
    const keys: string[] = []
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i)
      if (k?.startsWith(PREFIX)) keys.push(k)
    }
    keys.forEach((k) => window.sessionStorage.removeItem(k))
  } catch {
    // Storage blocked: nothing to clear.
  }
}

/**
 * Keeps an unsent form in sessionStorage so a session expiry or a
 * reload does not lose typing. `restored` holds the draft found at mount time.
 * `value` must be JSON-serialisable.
 */
export function useDraft<T>(key: string | null, value: T, enabled: boolean) {
  const [restored, setRestored] = useState<T | null>(() => readDraft<T>(key))
  const serialized = JSON.stringify(value)

  useEffect(() => {
    if (key && enabled) writeSerialized(key, serialized)
  }, [key, enabled, serialized])

  const clear = () => {
    discardDraft(key)
    setRestored(null)
  }

  return { restored, clear }
}
