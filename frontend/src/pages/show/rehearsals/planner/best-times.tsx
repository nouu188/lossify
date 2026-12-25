import { useState } from "react"

import { Button } from "@/components/ui/button"
import { MINUTE, type RankedWindow } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { endHm } from "@/lib/clock"
import type { FreeTimeSaid } from "@/lib/free-time"
import { TimeChoice } from "@/pages/show/rehearsals/planner/time-choice"
import {
  roomWords,
  windowWords,
} from "@/pages/show/rehearsals/planner/window-words"
import { startWithin } from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

const FIRST = 4

/** Times when most of the called people are free, best first, and why the others are not. One tap fills in the day and the hours. */
export function BestTimes({
  windows,
  durationMinutes,
  usualStart,
  chosenStarts,
  several = false,
  nameOf,
  saidAbout,
  onPick,
}: {
  windows: RankedWindow[]
  durationMinutes: number
  /** "19:00": where to start inside a window that is longer than the rehearsal. */
  usualStart: string
  chosenStarts: number[]
  /** More than one can be chosen. */
  several?: boolean
  nameOf: (memberId: string) => string
  /** What their free time says about a time they are not free at. */
  saidAbout: (memberId: string, start: number) => FreeTimeSaid
  onPick: (start: number) => void
}) {
  const t = useTexts("show")
  const format = useFormat()
  const [all, setAll] = useState(false)
  const iso = (ms: number) => new Date(ms).toISOString()

  return (
    <>
      <ul className="grid gap-1">
        {(all ? windows : windows.slice(0, FIRST)).map((window) => {
          const start = startWithin(
            window,
            usualStart,
            durationMinutes,
            format.timeZone
          )
          const end = start + durationMinutes * MINUTE
          const total = window.availableIds.length + window.missingIds.length
          return (
            <li key={window.start}>
              <TimeChoice
                selected={chosenStarts.includes(start)}
                isOneOfMany={several}
                onPick={() => onPick(start)}
              >
                <span className="flex flex-wrap justify-between gap-x-4">
                  <span className="font-semibold">
                    {format.dayTimeRange(iso(start), iso(end))}
                  </span>
                  <span className="text-sm font-semibold">
                    {t.planner.times.free({
                      free: window.availableIds.length,
                      called: total,
                    })}
                  </span>
                </span>
                <span className="block text-sm text-pretty text-muted-foreground">
                  {windowWords(t, window, { nameOf, saidAbout })}
                  {window.end - window.start > durationMinutes * MINUTE &&
                    ` ${roomWords(t, window, { from: format.time(iso(window.start)), to: endHm(format.time(iso(window.end))) })}`}
                </span>
              </TimeChoice>
            </li>
          )
        })}
      </ul>
      {windows.length > FIRST && !all && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-2 justify-self-start"
          onClick={() => setAll(true)}
        >
          {t.planner.times.more(windows.length - FIRST)}
        </Button>
      )}
    </>
  )
}
