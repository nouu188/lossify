import { useEffect, useState } from "react"

const DELAY_MS = 400
const SHOWN_MS = 300

/**
 * The mark that stands on the empty page while the app starts. That wait has two parts, the code of the page and who
 * is signed in, but to the reader it is one: the mark comes once, and stays until the page is there.
 */
let since = 0
let until = -Infinity

/** For what shows the mark: how long this wait has to go on until it is seen. Below 0: it is seen already. */
export function useStartMark() {
  const [delay] = useState(() => {
    const now = performance.now()
    if (now - until > 100) since = now
    return Math.round(DELAY_MS - (now - since))
  })
  useEffect(() => {
    until = Infinity
    return () => void (until = performance.now())
  }, [])
  return delay
}

/** How much longer the mark has to stay, so that it does not only flash. */
const markLeft = () => {
  const shown = performance.now() - since - DELAY_MS
  return shown > 0 ? Math.max(0, SHOWN_MS - shown) : 0
}

/** True while the start still waits, and a little longer where the mark has just come. */
export function useStartWait(isLoading: boolean) {
  const [wait, setWait] = useState({ isLoading, holds: false })
  if (wait.isLoading !== isLoading)
    setWait({ isLoading, holds: !isLoading && markLeft() > 0 })
  useEffect(() => {
    if (!wait.holds) return
    const timer = setTimeout(
      () => setWait({ isLoading: false, holds: false }),
      markLeft()
    )
    return () => clearTimeout(timer)
  }, [wait.holds])
  return isLoading || wait.holds
}
