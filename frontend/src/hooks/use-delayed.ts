import { useEffect, useState } from "react"

/** The value once it has stopped changing for `ms`: for searches that should not run on every key. */
export function useDelayed<T>(value: T, ms: number): T {
  const [delayed, setDelayed] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDelayed(value), ms)
    return () => window.clearTimeout(timer)
  }, [value, ms])
  return delayed
}
