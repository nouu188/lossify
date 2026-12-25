import { useState, type ReactNode } from "react"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import type { PollTimeDto } from "@/contracts/api"
import { overlaps, type Interval } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import {
  withoutTime,
  withTime,
  type ChosenTime,
} from "@/pages/show/rehearsals/planner/chosen-times"
import type { StepProps } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import { useTexts } from "@/texts"

/** Adds and takes off times to choose from. It asks before the answer of somebody goes with one: render `dialog` once. */
export function useChosenTimes({
  values,
  change,
  saved,
  times,
  meId,
}: Pick<StepProps, "values" | "change"> & {
  /** On the list already. */
  saved: PollTimeDto[]
  times: ChosenTime[]
  meId: string | null
}) {
  const { planner: words } = useTexts("show").polls
  const { common } = useTexts()
  const format = useFormat()
  const [asking, setAsking] = useState<ChosenTime | null>(null)

  const answersTo = (time: ChosenTime) =>
    time.saved?.answers.filter((a) => a.memberId !== meId).length ?? 0
  const takeOff = ({ start }: ChosenTime) =>
    change(withoutTime(values, saved, start))
  const remove = (time: ChosenTime) =>
    answersTo(time) > 0 ? setAsking(time) : takeOff(time)

  const dialog: ReactNode = asking && (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && setAsking(null)}
      title={words.removeQuestion}
      description={words.removeText({
        when: format.when(
          new Date(asking.start).toISOString(),
          new Date(asking.end).toISOString()
        ),
        others: answersTo(asking),
      })}
      confirmLabel={words.removeAction}
      cancelLabel={common.keepIt}
      destructive
      onConfirm={() => {
        takeOff(asking)
        setAsking(null)
      }}
    />
  )

  return {
    /** Takes the day along that was filled in for it. */
    add: (start: number) =>
      change({ ...withTime(values, saved, start), date: "" }),
    /**
     * `hour`: pressed in the grid, where every hour of a chosen time is marked. Where several lie in it, the one that begins
     * last goes: so the press that has chosen a time takes the same one off, also when 17:00 and 17:30 are both on the list.
     */
    toggle: (start: number, hour?: Interval) => {
      const chosen = times.findLast((time) =>
        hour ? overlaps(time, hour) : time.start === start
      )
      if (chosen) remove(chosen)
      else change(withTime(values, saved, start))
    },
    remove,
    dialog,
  }
}
