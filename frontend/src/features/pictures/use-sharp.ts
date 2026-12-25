import { useEffect, useEffectEvent, useRef, useState } from "react"

import { useOnline } from "@/hooks/use-online"

/** Whether the picture that is looked at is here. Another one starts anew, and a lost one that has another address now. */
export function useSharp(id: string, address: string) {
  const isOnline = useOnline()
  const [state, setState] = useState({ id, address, round: 0, is: "loading" })
  const isSame =
    state.id === id && (state.is !== "failed" || state.address === address)
  const now = isSame ? state : { id, address, round: 0, is: "loading" }
  const retry = () =>
    setState({ id, address, round: now.round + 1, is: "loading" })

  // Without a connection it failed for that reason: once more as soon as there is one.
  const isLost = now.is === "failed"
  const isLostOffline = isLost && !isOnline
  const wasLostOffline = useRef(false)
  const retryNow = useEffectEvent(retry)
  useEffect(() => {
    if (wasLostOffline.current && isOnline) retryNow()
    wasLostOffline.current = isLostOffline
  }, [isLostOffline, isOnline])

  return {
    isHere: now.is === "here",
    isLost,
    /** Another one: load it again. */
    round: `${id} ${now.round}`,
    arrived: () => setState({ ...now, is: "here" }),
    lost: () => setState({ ...now, address, is: "failed" }),
    retry,
  }
}
