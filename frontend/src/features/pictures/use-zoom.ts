import { useLayoutEffect, useRef, useState } from "react"

import { zoomOn, type Zoomed } from "@/features/pictures/zoom"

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
  return { box, size, toggle }
}
export type Zoom = ReturnType<typeof useZoom>
