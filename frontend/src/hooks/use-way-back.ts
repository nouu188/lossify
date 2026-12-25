import type { MouseEvent } from "react"
import { useLocation, useNavigate } from "react-router-dom"

interface CameFrom {
  from?: string
}

/** Goes with a link that opens a song, so that the song's own way back leads to this view. */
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
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return
      event.preventDefault()
      void navigate(-1)
    },
  }
}
