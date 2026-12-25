import type { NavigateFunction } from "react-router-dom"

let isOwn = false

/** Is the step in the history that is under way one of the app itself? */
export const isOwnStep = () => isOwn

/**
 * Goes back one entry for a button that says so. A menu or a sheet that is just closing stands in the way of Back only
 * when somebody presses it themselves (components/ui/close-on-back.tsx).
 */
export function stepBack(navigate: NavigateFunction) {
  isOwn = true
  // After the router, which has listened for longer.
  window.addEventListener("popstate", () => (isOwn = false), { once: true })
  void navigate(-1)
}
