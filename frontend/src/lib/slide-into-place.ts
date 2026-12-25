/** What moves and what stays behind when a choice turns into its result. */
export interface Leaving {
  /** Where the chosen thing was in the box. The box itself may move: a sheet stands on the bottom of the screen. */
  from: { left: number; top: number }
  /** The height of the box it is in. */
  height: number
  /** A picture of what goes away, still in its place. */
  ghost: HTMLElement
}

/** --duration-base and --ease-standard. */
export const TIMING = { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }

export const moves = () =>
  typeof Element.prototype.animate === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches

function placeIn(box: HTMLElement, element: Element) {
  const a = element.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  return { left: a.left - b.left, top: a.top - b.top }
}

/** Call before the change. null: nothing should move (reduced motion). */
export function leave(
  box: HTMLElement,
  chosen: Element,
  choices: HTMLElement
): Leaving | null {
  if (!moves()) return null
  const ghost = choices.cloneNode(true) as HTMLElement
  const { left, top } = placeIn(box, choices)
  ghost.inert = true
  ghost.setAttribute("aria-hidden", "true")
  ghost.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"))
  // Of the chosen one only the frame stays: what is in it is what moves.
  const frame = ghost.children[[...choices.children].indexOf(chosen)]
  for (const part of frame?.children ?? [])
    (part as HTMLElement).style.visibility = "hidden"
  Object.assign(ghost.style, {
    position: "absolute",
    pointerEvents: "none",
    top: `${top}px`,
    left: `${left}px`,
    width: `${choices.offsetWidth}px`,
  })
  return { from: placeIn(box, chosen), height: box.offsetHeight, ghost }
}

/** Call when the result is on the page: it slides from where it was chosen, the rest fades and the gap closes. */
export function arrive(
  box: HTMLElement,
  result: Element,
  { from, height, ghost }: Leaving
) {
  const to = placeIn(box, result)
  const newHeight = box.offsetHeight
  box.append(ghost)
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
    ...TIMING,
    fill: "forwards",
  }).onfinish = () => ghost.remove()
  box.animate(
    [
      { height: `${height}px`, overflow: "clip" },
      { height: `${newHeight}px`, overflow: "clip" },
    ],
    TIMING
  )
  result.animate(
    [
      {
        transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`,
      },
      { transform: "none" },
    ],
    TIMING
  )
}

/** Call when a box shows something else: that appears, and the box grows or shrinks to it from the height it had. */
export function changeContent(box: HTMLElement, height: number) {
  if (!moves()) return
  box.animate(
    [
      { height: `${height}px`, opacity: 0, overflow: "clip" },
      { height: `${box.offsetHeight}px`, opacity: 1, overflow: "clip" },
    ],
    TIMING
  )
}
