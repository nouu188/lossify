import { useEffect, useRef, useState } from "react"

import {
  startMetronome,
  type Pace,
  type Run,
  type ShowClick,
} from "@/lib/metronome"
import { useTexts } from "@/texts"

/** The metronome of a page. Leaving the page stops it. */
export function useMetronome({ tempo, meter }: Pace) {
  const t = useTexts()
  const [running, setRunning] = useState(false)
  const [refused, setRefused] = useState(false)
  /** The last thing that happened: a start, with its tempo, or a stop. */
  const [last, setLast] = useState<number | "stopped" | null>(null)
  const run = useRef<Run | null>(null)
  const picture = useRef<ShowClick>(null)

  const stop = () => {
    run.current?.stop()
    run.current = null
    picture.current?.(null)
    setRunning(false)
    setRefused(false)
    setLast((it) => it && "stopped")
  }
  const start = (audible: boolean) => {
    stop()
    run.current = startMetronome(
      { tempo, meter },
      {
        audible,
        onClick: (click) => picture.current?.(click),
        onRefused: () => setRefused(true),
      }
    )
    setRunning(true)
    setLast(tempo)
  }
  const changeSound = (audible: boolean) => {
    setRefused(false)
    run.current?.changeSound(audible)
  }

  useEffect(() => {
    run.current?.changePace({ tempo, meter })
  }, [tempo, meter])
  useEffect(() => () => run.current?.stop(), [])

  return {
    running,
    /** For the `BeatSwing` that shows the clicks. Nothing else renders with them. */
    picture,
    /** The browser did not let the sound through: only the picture goes on. */
    refused,
    /** For screen readers: said once for a start and once for a stop, never for a beat. */
    status:
      last === null
        ? ""
        : last === "stopped"
          ? t.music.metronomeOff
          : t.music.metronomeOn({ tempo: last }),
    start,
    stop,
    changeSound,
  }
}
