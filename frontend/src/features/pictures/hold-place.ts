/** Longer than the code of the dock takes to arrive the first time, on a slow line too. */
const WAIT_MS = 4000

/**
 * The column takes room from the page or gives it back, and everything on it moves. `element` stays at its height on
 * the screen. Whoever scrolls before that has gone on, and the page is left alone.
 */
export function holdPlace(element: Element | null) {
  const page = document.getElementById("main")
  if (!element || !page) return
  const { top } = element.getBoundingClientRect()
  const { clientWidth } = page

  const stop = () => {
    observer.disconnect()
    clearTimeout(timer)
    for (const event of ["wheel", "touchmove", "keydown"])
      window.removeEventListener(event, stop)
  }
  const observer = new ResizeObserver(() => {
    if (page.clientWidth === clientWidth) return
    window.scrollBy(0, element.getBoundingClientRect().top - top)
    stop()
  })
  const timer = setTimeout(stop, WAIT_MS)
  observer.observe(page)
  for (const event of ["wheel", "touchmove", "keydown"])
    window.addEventListener(event, stop, { passive: true })
}
