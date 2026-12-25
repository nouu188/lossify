const KEY = "Lossify.person.v1"

/** The account signed in on this device, shared by all tabs. null after logging out, or when storage is blocked. */
export function personHere(): string | null {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setPersonHere(userId: string | null): void {
  try {
    if (userId) window.localStorage.setItem(KEY, userId)
    else window.localStorage.removeItem(KEY)
  } catch {
    // Storage blocked: no telling who was here before.
  }
}
