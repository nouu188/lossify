import { useLayoutEffect, useRef } from "react"

/** The same as in lib/slide-into-place.ts. Imported from there, pages without a dialog would load all of this. */
const moves = () =>
  typeof Element.prototype.animate === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Longer than any dialog takes to go. */
const LIMIT_MS = 1000

/** Of what is taken away at the moment: a dialog inside another one goes with it. */
const going = new WeakSet<Node>()

/** A picture of an open dialog that is about to be taken off the page. It can only be looked at. */
function pictureOf(portal: HTMLElement): HTMLElement {
  const picture = portal.cloneNode(true) as HTMLElement
  picture.inert = true
  picture.ariaHidden = "true"
  picture.dataset.leaving = ""
  picture.removeAttribute("id")
  for (const element of picture.querySelectorAll("[id], [name]")) {
    element.removeAttribute("id")
    element.removeAttribute("name")
  }
  // Nothing is loaded or played a second time.
  for (const player of picture.querySelectorAll("iframe, audio, video")) {
    player.removeAttribute("src")
    player.removeAttribute("srcdoc")
    player.replaceChildren()
  }
  // What a copy does not take with it.
  const parts = portal.querySelectorAll<HTMLElement>("*")
  const copies = picture.querySelectorAll<HTMLElement>("*")
  const scrolled: (() => void)[] = []
  parts.forEach((part, i) => {
    const copy = copies[i]
    const { scrollTop, scrollLeft } = part
    if (scrollTop || scrollLeft)
      scrolled.push(() => copy.scrollTo(scrollLeft, scrollTop))
    if (part instanceof HTMLTextAreaElement || part instanceof HTMLInputElement)
      (copy as HTMLInputElement).value = part.value
  })
  picture.addEventListener("leave", () => scrolled.forEach((go) => go()))
  return picture
}

/** Shows the picture and lets it go the way a dialog that is closed goes: the same styles, `data-ending-style`. */
function letGo(picture: HTMLElement) {
  document.body.append(picture)
  picture.dispatchEvent(new Event("leave"))
  const parts = picture.querySelectorAll<HTMLElement>("[data-open]")
  // Seen open first, or there is nothing to go from.
  void picture.offsetWidth
  for (const part of parts) {
    part.removeAttribute("data-open")
    part.setAttribute("data-closed", "")
    part.setAttribute("data-ending-style", "")
  }
  const remove = () => picture.remove()
  const animations = picture.getAnimations({ subtree: true })
  void Promise.allSettled(animations.map(({ finished }) => finished)).then(
    remove
  )
  setTimeout(remove, LIMIT_MS)
}

/**
 * Many dialogs are drawn only for as long as they are open: they close by being taken off the page, and would vanish
 * in one picture while the page behind them jumps from dark to light. This stands in every dialog and sheet, and what
 * was on the screen then goes like one that is closed. Always the first thing in the portal: React takes the parts away
 * one by one, and this has to look before the first is gone.
 */
export function Leaving() {
  const here = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const portal = here.current?.closest<HTMLElement>("[data-base-ui-portal]")
    // One that is open from the start is there at once, and so is its darkness. The strip of the page's bar has to know.
    const shade = portal?.querySelector<HTMLElement>("[data-slot$=-overlay]")
    if (shade && !shade.hasAttribute("data-starting-style"))
      shade.dataset.atOnce = ""
    return () => {
      if (!portal || !moves()) return
      const isOpen = portal.querySelector(
        "[data-open]:not([data-ending-style])"
      )
      if (!isOpen) return
      const outer = portal.parentElement?.closest("[data-base-ui-portal]")
      going.add(portal)
      if (outer && going.has(outer)) return
      const picture = pictureOf(portal)
      queueMicrotask(() => {
        going.delete(portal)
        // It is still there: React only looked whether everything would be cleaned up.
        if (!portal.isConnected) letGo(picture)
      })
    }
  }, [])
  return <span ref={here} hidden />
}
