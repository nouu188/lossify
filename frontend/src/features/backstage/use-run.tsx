import { useState } from "react"

import { fullCode } from "@/features/backstage/load-full"
import { RunFull } from "@/features/backstage/run-full"
import { useOverEntry } from "@/features/pictures/over-entry"

export interface Run {
  spaceId: string
  /** They stay as they were when it opened, whatever arrives meanwhile. */
  ids: string[]
  /**
   * `fresh`: the new ones, one tap each. `stuck`: those that were refused. `sent`: those of this visit of the camera.
   * `before`: of an earlier show, only to look at.
   */
  kind: "fresh" | "stuck" | "sent" | "before"
}

/** Something on the whole screen over the page somebody is on. Back closes it, as it does with the dock. */
export function useOverPage<What>() {
  const { over, put, leave } = useOverEntry()
  const [run, setRun] = useState<{ what: What; isUp: boolean } | null>(null)
  const isOver = over === "run"
  // Its entry of the history comes a moment after it, and Back takes the entry away.
  if (run && !run.isUp && isOver) setRun({ ...run, isUp: true })
  if (run?.isUp && !isOver) setRun(null)
  return {
    show: (what: What) => {
      setRun({ what, isUp: false })
      void put("run")
    },
    shown: run?.isUp && isOver ? run.what : null,
    leave,
  }
}

/** Pictures of the album on the whole screen. */
export function useRun(finalFocus?: () => HTMLElement | null) {
  const { show, shown, leave } = useOverPage<Run>()
  return {
    open: (what: Run) => fullCode.open(() => show(what)),
    full: shown && (
      <RunFull {...shown} onClose={leave} finalFocus={finalFocus} />
    ),
  }
}
