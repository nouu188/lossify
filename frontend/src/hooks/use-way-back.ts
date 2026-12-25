import type { MouseEvent } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import { picturesOf } from "@/features/backstage/album-path"
import { stepBack } from "@/lib/step-back"
import { useTexts } from "@/texts"

interface CameFrom {
  from?: string
}

/** For a new tab, or anything else that the browser does with a link by itself. */
const isOwnWay = (event: MouseEvent) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey

/** Goes with a link to a song, the camera or the sorting page, so that the way back from there leads to this view. */
export function useCameFrom(): CameFrom {
  const { pathname, search } = useLocation()
  return { from: pathname + search }
}

/**
 * For the link out of a song: back to the page of this show it was opened from, or `otherwise`. The page before in
 * the history is that page, so going back to it also brings back how far it was scrolled.
 */
export function useWayBack(show: string, otherwise: string) {
  const state = useLocation().state as CameFrom | null
  const navigate = useNavigate()
  if (!state?.from?.startsWith(`${show}/`)) return { to: otherwise }
  return {
    to: state.from,
    onClick: (event: MouseEvent) => {
      if (isOwnWay(event)) return
      event.preventDefault()
      stepBack(navigate)
    },
  }
}

/** One way out of a page on the whole screen, for a link and for anything else that leaves. */
export interface WayOut {
  to: string
  /** What the place is called. */
  name: string
  leave: () => void
  onClick: (event: MouseEvent) => void
}

/**
 * The ways out of the camera and the sorting page of a show. Where the page before in the history is that place, they go
 * back to it, and it is as it was left. Anything else takes the place of this page: Back must not open it again.
 */
export function useWaysOut(spaceId: string) {
  const { pages } = useTexts().common
  const { from } = (useLocation().state as CameFrom | null) ?? {}
  const navigate = useNavigate()
  const before = from?.split("?")[0].replace(/\/$/, "")
  const wayTo = (path: string, name: string): WayOut => {
    const to = before === path && from ? from : path
    const leave = () =>
      before === path
        ? stepBack(navigate)
        : void navigate(to, { replace: true })
    return {
      to,
      name,
      leave,
      onClick: (event) => {
        if (isOwnWay(event)) return
        event.preventDefault()
        leave()
      },
    }
  }
  const home = wayTo("/app", pages.home)
  const pictures = wayTo(picturesOf(spaceId), pages.pictures)
  const known = {
    "/app": home,
    "/app/shows": wayTo("/app/shows", pages.shows),
    [picturesOf(spaceId)]: pictures,
  }
  return {
    /** Where somebody came from. undefined: they opened the address itself. */
    cameFrom: before === undefined ? undefined : known[before],
    home,
    pictures,
  }
}
