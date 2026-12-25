import type { HomeDto, MembershipDto } from "@/contracts/api"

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

/**
 * Another device knows nothing of a Welcome that was finished on the first one. Whoever has marked free time, or runs a
 * club that has a show, has been here before. Free time from an admin says nothing about that until they agree to it.
 */
export function hasBeenHere(
  home: Pick<HomeDto, "hasUpcomingAvailability" | "freeTimeHelp">,
  runsShows: boolean
): boolean {
  return (
    runsShows || (home.hasUpcomingAvailability && home.freeTimeHelp === null)
  )
}
