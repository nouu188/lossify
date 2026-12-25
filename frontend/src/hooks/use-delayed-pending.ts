import { useEffect, useState } from "react"

/**
 * Shows nothing for `delay` ms, then keep the skeleton for at
 * least `minShow` ms so it never flickers.
 */
export function useDelayedPending(
  pending: boolean,
  delay = 400,
  minShow = 200
): boolean {
  const [visible, setVisible] = useState(false)
  const [shownAt, setShownAt] = useState<number | null>(null)

  useEffect(() => {
    if (pending) {
      const timer = setTimeout(() => {
        setShownAt(Date.now())
        setVisible(true)
      }, delay)
      return () => clearTimeout(timer)
    }
    if (!visible) return
    const elapsed = shownAt === null ? minShow : Date.now() - shownAt
    const timer = setTimeout(
      () => {
        setVisible(false)
        setShownAt(null)
      },
      Math.max(0, minShow - elapsed)
    )
    return () => clearTimeout(timer)
  }, [pending, delay, minShow, visible, shownAt])

  return visible
}
