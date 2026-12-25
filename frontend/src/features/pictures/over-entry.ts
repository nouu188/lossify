import { useLocation, useNavigate } from "react-router-dom"

import type { Over, ViewState } from "@/hooks/use-view-params"
import { stepBack } from "@/lib/step-back"

const overOf = (state: unknown) => (state as ViewState | null)?.over

/**
 * An entry of the history for a picture that covers the page, so that Back takes the picture away and leaves the page
 * where it is. The router remembers a place on the page for each entry; `scrollKey` lets this one share it with the
 * entry below (app-layout.tsx), or the page would jump when somebody comes back to it from another tab.
 */
export function useOverEntry() {
  const { search, state, key } = useLocation()
  const navigate = useNavigate()
  const mark = overOf(state)

  const put = async (what: Over["what"]) => {
    // Marked first: a page opened from a link would jump to its strip of tabs on the way back.
    if (!mark)
      await navigate(
        { search },
        {
          replace: true,
          preventScrollReset: true,
          state: { ...state, by: "view" },
        }
      )
    // The router has the key of that new entry only here. `useLocation` has it one drawing later.
    const below = (window.history.state as { key?: string } | null)?.key ?? key
    const over: Over = {
      what,
      visit: performance.timeOrigin,
      scrollKey: mark?.scrollKey ?? below,
    }
    await navigate(
      { search },
      {
        preventScrollReset: true,
        state: { ...state, by: "view", over } satisfies ViewState,
      }
    )
  }

  return {
    /** What lies over the page in this entry. After a reload: nothing. */
    over: mark?.visit === performance.timeOrigin ? mark.what : undefined,
    put,
    leave: () => stepBack(navigate),
  }
}
