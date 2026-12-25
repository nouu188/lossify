import { X } from "lucide-react"
import { useId, useRef, useState } from "react"

import { TimeSelect } from "@/components/shared/time-select"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import type { RehearsalWarning } from "@/contracts/api"
import { why } from "@/contracts/problems"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useFormat } from "@/hooks/use-format"
import { minutesBetweenHm, timeOptions } from "@/lib/clock"
import {
  tooMany,
  typedTime,
  whyNot,
  type ChosenTime,
} from "@/pages/show/rehearsals/planner/chosen-times"
import type { PlannerData } from "@/pages/show/rehearsals/planner/use-consequences"
import type { StepProps } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import { DayField } from "@/pages/show/rehearsals/planner/time-fields"
import { warningText } from "@/pages/show/rehearsals/rehearsal-model"
import { WarningsList } from "@/pages/show/rehearsals/warnings-list"
import { useTexts } from "@/texts"

/** A day and a start of one's own, and everything that is chosen, wherever it was found. */
export function SeveralTimes({
  data,
  values,
  change,
  errorFor,
  times,
  onAdd,
  onRemove,
}: StepProps & {
  data: PlannerData
  times: (ChosenTime & { warnings: RehearsalWarning[] })[]
  onAdd: (start: number) => void
  onRemove: (time: ChosenTime) => void
}) {
  const t = useTexts("show")
  const words = t.polls.planner
  const format = useFormat()
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  useFocusAfterRemoval(times.length, heading)
  const { durationMinutes: minutes } = values
  const around = {
    now: data.now,
    timeZone: data.timeZone,
    present: data.rehearsal && Date.parse(data.rehearsal.startsAt),
  }
  /** Why the time that is filled in was not added. */
  const [refused, setRefused] = useState<string>()
  const fill = (patch: { date?: string; start?: string }) => {
    setRefused(undefined)
    // Looked at again, now that the reason may be gone.
    change({ ...patch, times: values.times })
  }
  const add = () => {
    const start = typedTime(values, data.timeZone)
    const reason =
      start === null ? why("rehearsal/no-day") : whyNot(start, minutes, around)
    setRefused(reason)
    if (start !== null && !reason) onAdd(start)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div
        role="group"
        aria-labelledby={`${id}-other`}
        className="grid grid-cols-[minmax(0,1fr)] gap-3"
      >
        <h3 id={`${id}-other`} className="text-sm font-semibold">
          {t.shared.poll.form.other}
        </h3>
        <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 @max-[16rem]:grid-cols-1 @[27rem]:grid-cols-[1.7fr_1fr_auto]">
          <DayField
            data={data}
            value={values.date}
            onChange={(date) => fill({ date })}
            error={refused ?? tooMany(times) ?? errorFor("times")}
          />
          <div className="grid gap-1.5">
            <Label htmlFor="start">{t.planner.when.start}</Label>
            <TimeSelect
              id="start"
              value={values.start}
              // It ends on the same day.
              times={timeOptions({ current: values.start }).filter(
                (hm) => minutesBetweenHm(hm, "24:00") >= minutes
              )}
              onChange={(start) => fill({ start })}
            />
          </div>
          {/* In line with the fields, below the height of their labels. */}
          <Button
            type="button"
            variant="outline"
            className="@min-[16rem]:mt-5"
            onClick={add}
          >
            {words.addTime}
          </Button>
        </div>
      </div>
      {times.length > 0 && (
        <div>
          <h3
            ref={heading}
            id={`${id}-chosen`}
            tabIndex={-1}
            className="text-sm font-semibold outline-none"
          >
            {words.chosen(times.length)}
          </h3>
          <ul aria-labelledby={`${id}-chosen`} className="divide-y">
            {times.map((time) => {
              const { start, end, saved, warnings } = time
              const from = new Date(start).toISOString()
              const to = new Date(end).toISOString()
              // That whoever suggested it can come is no news.
              const answers =
                saved?.answers.filter(
                  (a) => a.memberId !== saved.suggestedBy?.memberId
                ).length ?? 0
              return (
                <li key={start} className="flex items-start gap-3 py-2">
                  <div className="grid min-w-0 flex-1 gap-0.5 py-2 text-sm text-pretty text-muted-foreground">
                    <p className="text-base font-semibold text-foreground">
                      {format.dayTimeRange(from, to)}
                    </p>
                    {saved?.suggestedBy && (
                      <p>
                        {t.shared.poll.suggestedBy({
                          name:
                            saved.suggestedBy.memberId === data.meId
                              ? null
                              : saved.suggestedBy.name,
                        })}
                      </p>
                    )}
                    {answers > 0 && <p>{words.answers(answers)}</p>}
                    <WarningsList
                      items={warnings.map((w) =>
                        warningText(t, w, data.memberById, data.showNames)
                      )}
                    />
                    <FieldError
                      message={whyNot(
                        start,
                        minutes,
                        saved ? { ...around, now: 0 } : around
                      )}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="-mr-2 shrink-0 pointer-coarse:size-11"
                    aria-label={words.remove({ when: format.when(from, to) })}
                    onClick={() => onRemove(time)}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
