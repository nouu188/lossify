import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"

import { zoomOn, type Zoomed } from "@/features/pictures/zoom"

/** How far an arrow key moves an enlarged picture. */
const KEY_PX = 120
const WAYS: Record<string, ScrollToOptions> = {
  ArrowLeft: { left: -KEY_PX },
  ArrowRight: { left: KEY_PX },
  ArrowUp: { top: -KEY_PX },
  ArrowDown: { top: KEY_PX },
}

/** Enlarging the picture `id` in its box. Another picture is whole again. */
export function useZoom(id: string) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<{ id: string; size: Zoomed } | null>(null)
  const size = state?.id === id ? state.size : null
  useLayoutEffect(() => {
    if (size) box.current?.scrollTo(size.left, size.top)
  }, [size])

  /** `finger`: a place on the screen that stays under the finger. */
  const toggle = (finger?: { x: number; y: number }) => {
    if (size) return setState(null)
    const image = box.current?.querySelector("img")
    if (!box.current || !image?.naturalWidth) return
    const { left, top } = box.current.getBoundingClientRect()
    setState({
      id,
      size: zoomOn(
        image.naturalWidth / image.naturalHeight,
        { width: box.current.clientWidth, height: box.current.clientHeight },
        finger && { x: finger.x - left, y: finger.y - top }
      ),
    })
  }
  /** An arrow key moves the enlarged picture. False: the key is not for it. */
  const move = ({ key }: Pick<KeyboardEvent, "key">): boolean => {
    if (!size || !WAYS[key]) return false
    box.current?.scrollBy(WAYS[key])
    return true
  }
  return { box, size, toggle, move }
}
export type Zoom = ReturnType<typeof useZoom>
