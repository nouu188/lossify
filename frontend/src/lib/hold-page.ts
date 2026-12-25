/**
 * The page behind a dialog or a menu, where the scroll bar takes room beside the page (Windows, Linux).
 *
 * Base UI holds it by hiding the bar: `overflow: hidden` on <html>. There the whole window blinks with every menu, and
 * everything that is measured in `vw` jumps. So the bar stays (`data-holds`, src/index.css), and the wheel and the keys
 * are stopped here instead. Where the bar lies over the page, on phones and on a Mac, nothing shows and Base UI's way is
 * kept.
 *
 * Somebody who takes the bar itself moves the page, on purpose. Putting it back after every step was tried: the page
 * trembles, because the browser draws the step first.
 */
export function holdPageBehind() {
  const root = document.documentElement
  let holds = false
  const update = () => {
    const should = root.style.overflowY === "hidden" && barTakesRoom()
    if (should === holds) return
    holds = should
    root.toggleAttribute("data-holds", holds)
    // Only for as long as it is needed: such a listener slows down every scrolling.
    if (holds) {
      window.addEventListener("wheel", stopWheel, { passive: false })
      window.addEventListener("keydown", awaitKey, true)
    } else {
      window.removeEventListener("wheel", stopWheel)
      window.removeEventListener("keydown", awaitKey, true)
    }
  }
  // Runs before the window is painted again, so the bar is never seen to go.
  const observer = new MutationObserver(update)
  observer.observe(root, { attributes: true, attributeFilter: ["style"] })
}

function barTakesRoom() {
  const box = document.createElement("div")
  box.style.cssText =
    "position:absolute;visibility:hidden;width:50px;height:50px;overflow:scroll"
  document.body.append(box)
  const takesRoom = box.offsetWidth > box.clientWidth
  box.remove()
  return takesRoom
}

function stopWheel(event: WheelEvent) {
  // With Ctrl it enlarges the page.
  if (event.cancelable && !event.ctrlKey && !scrollsInside(event))
    event.preventDefault()
}

/**
 * A list or field gets the key first. Base UI lets no arrow out of a dialog, so the look at what is left of it happens
 * right at the dialog's portal, after everything inside.
 */
function awaitKey({ target }: KeyboardEvent) {
  const portal =
    target instanceof Element
      ? target.closest<HTMLElement>("[data-base-ui-portal]")
      : null
  const last = portal ?? document.body
  last.addEventListener("keydown", stopKey, { once: true })
}

/** Where a key scrolls to. */
const KEYS: Partial<Record<string, { deltaX?: number; deltaY?: number }>> = {
  ArrowUp: { deltaY: -1 },
  ArrowDown: { deltaY: 1 },
  ArrowLeft: { deltaX: -1 },
  ArrowRight: { deltaX: 1 },
  PageUp: { deltaY: -1 },
  PageDown: { deltaY: 1 },
  Home: { deltaY: -1 },
  End: { deltaY: 1 },
  " ": { deltaY: 1 },
}

/** Here a key writes, chooses or plays. */
const OWN_KEYS = ":is(input, textarea, select, audio, video)"

function stopKey(event: KeyboardEvent) {
  const { key, target, altKey, ctrlKey, metaKey, shiftKey } = event
  const way = KEYS[key]
  if (!way || event.defaultPrevented || !(target instanceof Element)) return
  // Alt with an arrow goes back a page. With Ctrl only these two scroll.
  if (altKey || metaKey || (ctrlKey && key !== "Home" && key !== "End")) return
  if (target.closest(OWN_KEYS)) return
  const isSpace = key === " "
  // It presses the button.
  if (isSpace && target.closest("button, summary")) return
  const { deltaX = 0, deltaY = 0 } = way
  if (
    !scrollsInside({
      target,
      deltaX,
      deltaY: isSpace && shiftKey ? -1 : deltaY,
    })
  )
    event.preventDefault()
}

/** Whether something in the dialog or list, seen from here, still has a way to go in this direction. */
export function scrollsInside({
  target,
  deltaX,
  deltaY,
}: Pick<WheelEvent, "target" | "deltaX" | "deltaY">) {
  const hasWay = (delta: number, at: number, seen: number, all: number) =>
    delta < 0 ? at > 0 : delta > 0 && at + seen < all - 1
  for (
    let box = target instanceof Element ? target : null;
    box && box !== document.body && box !== document.documentElement;
    box = box.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(box)
    if (
      (isScroller(overflowY) &&
        hasWay(deltaY, box.scrollTop, box.clientHeight, box.scrollHeight)) ||
      (isScroller(overflowX) &&
        hasWay(deltaX, box.scrollLeft, box.clientWidth, box.scrollWidth))
    )
      return true
  }
  return false
}

const isScroller = (overflow: string) =>
  overflow === "auto" || overflow === "scroll"
