import { clearDrafts } from "@/hooks/use-draft"
import { personHere, setPersonHere } from "@/lib/person-here"
import { forgetStage } from "@/lib/stage-memory"

/** Removes what the person using this device typed or saved on it. */
function forgetPerson() {
  clearDrafts()
  forgetStage()
}

/**
 * Notes who signs in. Drafts and saved lineups outlive an ended session, so its owner finds them again;
 * when someone else signs in they go.
 */
export function personSignedIn(userId: string) {
  if (personHere() === userId) return
  forgetPerson()
  setPersonHere(userId)
}

export function personLoggedOut() {
  forgetPerson()
  setPersonHere(null)
}
