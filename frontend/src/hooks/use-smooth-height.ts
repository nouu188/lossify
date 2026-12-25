import { useLayoutEffect, useRef, type RefObject } from "react"

import { moves, TIMING } from "@/lib/slide-into-place"

/** When `content` changes, the box grows or shrinks to it, and what is below it moves along instead of jumping. */
export function useSmoothHeight(
  box: RefObject<HTMLElement | null>,
  content: string
) {
  const last = useRef<{ content: string; height: number; width: number }>(null)
  // After every render: the height from just before a change is the one to start from.
  useLayoutEffect(() => {
    if (!box.current) return
    const { offsetHeight: height, offsetWidth: width } = box.current
    const before = last.current
    last.current = { content, height, width }
    if (!before || before.content === content || before.width !== width) return
    if (before.height === height || !moves()) return
    box.current.animate(
      [
        { height: `${before.height}px`, overflow: "clip" },
        { height: `${height}px`, overflow: "clip" },
      ],
      TIMING
    )
  })
}
