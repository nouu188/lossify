import type { MembershipDto } from "@/contracts/api"

/** Welcome is shown once, and can be skipped for good. */
const skippedKey = (memberId: string) => `Lossify.welcome.skipped.${memberId}`

export function isWelcomeSkipped(memberId: string): boolean {
  try {
    return window.localStorage.getItem(skippedKey(memberId)) !== null
  } catch {
    // Storage blocked: Welcome simply comes back next time.
    return false
  }
}

export function markWelcomeSkipped(memberId: string): void {
  try {
    window.localStorage.setItem(skippedKey(memberId), "1")
  } catch {
    // Storage is optional.
  }
}

/** First sign-in: nobody has picked their parts yet, or somebody else did, and Welcome was not finished. */
export function needsWelcome(membership: MembershipDto): boolean {
  return (
    (membership.capabilities.length === 0 || membership.partsBy !== null) &&
    !isWelcomeSkipped(membership.memberId)
  )
}
