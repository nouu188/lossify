/**
 * Takes the keyboard to a place and brings it into view, for when what somebody used goes away with what it did. `whole`: what
 * should be in view with it.
 */
export function landOn(
  place: HTMLElement | null,
  whole: Element | null = place
): void {
  place?.focus({ preventScroll: true })
  whole?.scrollIntoView({ block: "nearest" })
}
