/** As long as the second half of a double tap may take. */
const QUIET_MS = 350

/** What covered the page has just gone under the finger: the next tap is not meant for what lies there now. */
export function ignoreTaps() {
  const swallow = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener("click", swallow, true)
  setTimeout(() => window.removeEventListener("click", swallow, true), QUIET_MS)
}
