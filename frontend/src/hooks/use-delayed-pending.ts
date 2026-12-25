import { useEffect, useState } from "react"

/**
 * For a placeholder: nothing for `delay` ms, then at least `minShow` ms of it, because one that is gone at once is a
 * flicker. Show it for as long as this is true, also when what it stands for has arrived meanwhile.
 */
export function useDelayedPending(
  pending: boolean,
  delay = 400,
  minShow = 300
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

  return visible || (pending && delay === 0)
}
