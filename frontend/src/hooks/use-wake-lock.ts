import { useEffect } from "react"

/** Keeps the screen on while `active`. The browser drops the lock when the page is hidden, so it is asked for again. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return
    let lock: WakeLockSentinel | null = null
    let left = false

    const hold = async () => {
      if (document.hidden || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock.request("screen")
        if (left) void next.release()
        else lock = next
      } catch {
        // Refused, for example in battery saver.
      }
    }

    void hold()
    document.addEventListener("visibilitychange", hold)
    return () => {
      left = true
      document.removeEventListener("visibilitychange", hold)
      void lock?.release()
    }
  }, [active])
}
