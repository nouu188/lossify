import { useState } from "react"

import type { SongDto } from "@/contracts/api"
import type { Pace } from "@/lib/metronome"

/** Where the metronome begins when nobody knows the tempo yet. */
const START_TEMPO = 100

/** What one person tries on the metronome. Nobody else sees it until a show admin keeps it for the show. */
export function useTriedPace(song: SongDto) {
  const [tried, setTried] = useState<Partial<Pace>>({})
  const { tempo, meter } = tried
  const changed: Partial<Pace> = {
    ...(tempo !== undefined && tempo !== song.tempo && { tempo }),
    ...(meter !== undefined && meter !== song.meter && { meter }),
  }
  const same = Object.keys(changed).length === 0
  // The show plays it like that now. The try is over, so what others change later comes through.
  if (same && Object.keys(tried).length > 0) setTried({})

  return {
    pace: {
      tempo: tempo ?? song.tempo ?? START_TEMPO,
      meter: meter ?? song.meter,
    } satisfies Pace,
    /** Only what is not as the show plays it. null when nothing is. */
    changed: same ? null : changed,
    change: (part: Partial<Pace>) => setTried({ ...tried, ...part }),
    reset: () => setTried({}),
  }
}

export type TriedPace = ReturnType<typeof useTriedPace>
