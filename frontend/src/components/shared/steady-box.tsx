import { useLayoutEffect, useRef, type ComponentProps } from "react"

import { cn } from "@/lib/utils"

/**
 * A list that is searched, in a flex column. While `isHeld`, it stays as tall as it was before the first letter: what
 * floats is placed by its height, so the field would move under the hands of whoever is typing. With less room it still
 * gives way.
 */
export function SteadyBox({
  isHeld,
  className,
  ...props
}: ComponentProps<"div"> & { isHeld: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const height = useRef(0)
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    if (isHeld) {
      if (height.current > 0) element.style.flexBasis = `${height.current}px`
      return () => void (element.style.flexBasis = "")
    }
    const observer = new ResizeObserver(
      () => (height.current = element.offsetHeight)
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [isHeld])
  return (
    <div
      ref={box}
      // The names keep their width too when the bar beside them is not needed any more.
      className={cn("[scrollbar-gutter:stable] overflow-y-auto", className)}
      {...props}
    />
  )
}
