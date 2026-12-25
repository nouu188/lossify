import { useEffect, useRef, useState } from "react"

import { TimeSelect } from "@/components/shared/time-select"
import type { RehearsalDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useLeave } from "@/hooks/use-leave"
import { arrivalTimes } from "@/pages/show/rehearsals/answers"
import { useTexts } from "@/texts"

/** Longer than from one key to the next: who types "1930" passes 19:00 on the way. */
const SETTLED_MS = 700

/** Optional, so it never takes the focus. Only a time can be chosen: nobody writes a reason for somebody else. */
export function AnswerTimeField({
  name,
  rehearsal,
  note,
  onSave,
  onDone,
}: {
  name: string
  rehearsal: RehearsalDto
  /** What they said themselves is not offered here, and stays until a time is chosen. */
  note: string
  onSave: (time: string) => void
  /** The field is left. */
  onDone: (byKey: boolean) => void
}) {
  const { answers: words } = useTexts("show").rehearsals
  const format = useFormat()
  const [times] = useState(() => {
    const ahead = arrivalTimes(rehearsal, Date.now()).map(format.time)
    return !/^\d\d:\d\d$/.test(note) || ahead.includes(note)
      ? ahead
      : [note, ...ahead]
  })
  const [time, setTime] = useState(times.includes(note) ? note : "")
  const saved = useRef(time)
  const save = () => {
    if (time === saved.current) return
    saved.current = time
    onSave(time)
  }
  useEffect(() => {
    const timer = window.setTimeout(save, SETTLED_MS)
    return () => window.clearTimeout(timer)
  })
  useLeave(save)
  return (
    <TimeSelect
      times={times}
      emptyLabel={words.noTime}
      placeholder={words.when}
      value={time}
      aria-label={words.whenFor({ name })}
      className="mt-2 max-w-xs"
      onChange={setTime}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return
        event.preventDefault()
        onDone(true)
      }}
      onBlur={() => onDone(false)}
    />
  )
}
