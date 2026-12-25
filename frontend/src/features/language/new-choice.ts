/**
 * A choice made on this device that the account does not know yet: tapped before signing in, or without signal. Kept
 * for this visit only, so that nobody's choice ends up in the account of the next person on a shared computer.
 */
const KEY = "Lossify.lang.new"

export const markNewChoice = () => {
  try {
    sessionStorage.setItem(KEY, "1")
  } catch {
    // Storage blocked: the account keeps what it had.
  }
}
export const choiceTaken = () => {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing was kept either.
  }
}
export const hasNewChoice = () => {
  try {
    return sessionStorage.getItem(KEY) !== null
  } catch {
    return false
  }
}
