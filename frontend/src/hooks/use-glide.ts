import { useLayoutEffect, useRef, type RefObject } from "react"

import { moves, TIMING } from "@/lib/slide-into-place"

/**
 * When `order` changes, everything in the box marked with `data-glide="<its id>"` glides from its old place to its new
 * one, also into another list. The box has to be `relative`, with nothing positioned between it and the marked ones.
 */
export function useGlide(box: RefObject<HTMLElement | null>, order: string) {
  const last = useRef<{
    order: string
    width: number
    places: Map<string, { left: number; top: number }>
  } | null>(null)

  // After every render: the places from just before a change are the ones to start from.
  useLayoutEffect(() => {
    if (!box.current) return
    const width = box.current.offsetWidth
    const marked = [
      ...box.current.querySelectorAll<HTMLElement>("[data-glide]"),
    ]
    const before = last.current
    last.current = {
      order,
      width,
      // Unlike getBoundingClientRect these know nothing of a glide that is still running.
      places: new Map(
        marked.map((e) => [
          e.dataset.glide ?? "",
          { left: e.offsetLeft, top: e.offsetTop },
        ])
      ),
    }
    if (!before || before.order === order || before.width !== width) return
    if (!moves()) return
    for (const element of marked) {
      const from = before.places.get(element.dataset.glide ?? "")
      if (!from) continue
      const x = from.left - element.offsetLeft
      const y = from.top - element.offsetTop
      if (x === 0 && y === 0) continue
      element.animate(
        [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }],
        TIMING
      )
    }
  })
}
