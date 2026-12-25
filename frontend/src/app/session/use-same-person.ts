import { useEffect, useRef } from "react"

import { personSignedIn } from "@/app/session/device-owner"
import { clearDrafts } from "@/hooks/use-draft"
import { leavePage } from "@/lib/leave-page"
import { personHere } from "@/lib/person-here"

/**
 * Leaves this page when it no longer belongs to the person on this device: they logged out, or somebody else signed in,
 * in another tab or before the Back button brought this page back.
 *
 * `stayOn`: the address of a page that is open to everyone. It then starts afresh there instead.
 */
export function useSamePerson(
  /** null: nobody any more, because they signed out on this very page. */
  userId: string | null | undefined,
  stayOn?: string
) {
  const shownFor = useRef<string>(undefined)

  useEffect(() => {
    if (userId === null) shownFor.current = undefined
    if (!userId) return
    const leave = (path: string) => {
      clearDrafts()
      leavePage(stayOn ?? path)
    }
    if (shownFor.current && shownFor.current !== userId) return leave("/app")
    shownFor.current = userId

    personSignedIn(userId)
    if (personHere() !== userId) return // Storage blocked: the tabs cannot tell each other.

    const check = () => {
      const now = personHere()
      if (now !== userId) leave(now ? "/app" : "/login")
    }
    window.addEventListener("storage", check)
    window.addEventListener("pageshow", check)
    document.addEventListener("visibilitychange", check)
    return () => {
      window.removeEventListener("storage", check)
      window.removeEventListener("pageshow", check)
      document.removeEventListener("visibilitychange", check)
    }
  }, [userId, stayOn])
}
