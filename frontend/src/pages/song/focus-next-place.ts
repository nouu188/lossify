/**
 * After a place is filled: on to the next empty one, further down first. With none left, to the button marked with
 * `data-places-done`, else to the line that was just filled. After a part is removed `line` is the one beside it.
 */
export function focusNextPlace(line: HTMLElement) {
  const list =
    line.closest('[role="dialog"]') ?? line.closest("section") ?? line
  const places = [
    ...list.querySelectorAll<HTMLElement>("[data-place]:not([inert]) button"),
  ]
  const next =
    places.find(
      (button) =>
        line.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING
    ) ??
    places[0] ??
    list.querySelector<HTMLElement>("[data-places-done]") ??
    line.querySelector("button") ??
    list.querySelector("button")
  next?.focus({ preventScroll: true })
  next?.scrollIntoView({ block: "nearest" })
}
