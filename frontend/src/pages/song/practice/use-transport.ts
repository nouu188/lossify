import { useEffect, useEffectEvent, useRef, useState } from "react"

import type { Loop } from "@/pages/song/practice/loop"
import type { Media } from "@/pages/song/practice/media"

const TICK_MS = 50
/** The clock on screen moves in steps, so the page does not redraw twenty times a second. */
const CLOCK_STEP_SEC = 0.25
/** A player in a frame reports its old position for a moment after it was told to move. */
const SETTLE_MS = 400

/** Clock, repeat and speed for whatever is playing. */
export function useTransport(
  media: Media | null,
  playing: boolean,
  loop: Loop | null
) {
  const [time, setTime] = useState(0)
  const [rate, setRate] = useState(1)
  const shown = useRef(0)
  const settledAt = useRef(0)

  const show = (seconds: number) => {
    shown.current = seconds
    setTime(seconds)
  }
  const now = () =>
    media && performance.now() >= settledAt.current
      ? media.time()
      : shown.current
  const seek = (seconds: number) => {
    if (!media) return
    const target = Math.min(Math.max(seconds, 0), media.duration() || seconds)
    media.seek(target)
    settledAt.current = performance.now() + SETTLE_MS
    show(target)
  }
  const tick = useEffectEvent(() => {
    const at = now()
    if (loop?.end != null && (at >= loop.end || at < loop.start - 1))
      return seek(loop.start)
    if (Math.abs(at - shown.current) >= CLOCK_STEP_SEC) show(at)
  })

  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(tick, TICK_MS)
    return () => window.clearInterval(id)
  }, [playing])

  return {
    time,
    rate,
    seek,
    /** Exact position, for marking and looping. */
    now,
    /** The recording reached its end: a repeat that lasts until there starts over. */
    ended: () => {
      if (loop?.end == null) return
      seek(loop.start)
      media?.play()
    },
    changeRate: (next: number) => {
      media?.setRate(next)
      setRate(next)
    },
  }
}

export type Transport = ReturnType<typeof useTransport>
