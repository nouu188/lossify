import { useEffect } from "react"

import { useHeldChanges, useStarting } from "@/app/api/server-watch"
import { toast } from "@/lib/toasts"
import { textsNow } from "@/texts"

/**
 * Somebody saved something and the server is still starting. It is said in a message, because the sheet they typed in lies
 * over the page and its banner. It goes as soon as the change is on its way.
 */
export function WaitingChange() {
  const isStarting = useStarting()
  const isSaid =
    useHeldChanges() > 0 && isStarting !== null && isStarting !== "held"
  useEffect(() => {
    if (!isSaid) return
    const id = toast.add({
      title: textsNow().shared.state.changeWaits,
      type: "loading",
      timeout: 0,
    })
    return () => toast.close(id)
  }, [isSaid])
  return null
}
