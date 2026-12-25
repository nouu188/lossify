/** Was a list, a menu or a calendar open when the last press began? They are the popups that have a side. */
let wasListOpen = false
window.addEventListener(
  "pointerdown",
  () => {
    wasListOpen = document.querySelector("[data-side][data-open]") !== null
  },
  true
)

/** A press or a swipe beside an open list closes the list, and never the form behind it as well. */
export function keepBehindList(
  open: boolean,
  { reason, cancel }: { reason: string; cancel: () => void }
): boolean {
  const keep =
    !open && wasListOpen && (reason === "outside-press" || reason === "swipe")
  if (keep) cancel()
  return keep
}
