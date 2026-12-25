import { CalendarCheck } from "lucide-react"
import { useState } from "react"

import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import { DateField } from "@/components/shared/date-field"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { TimeSelect } from "@/components/shared/time-select"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import type { SpaceDto } from "@/contracts/api"
import { HOUR, todayYmd, zonedParts, zonedToInstant } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { notify } from "@/lib/notify"
import { isConflict, problemMessage } from "@/lib/problem"
import { rehearsalsThere } from "@/pages/show/gear/rehearsals-there"
import type { GearActions } from "@/pages/show/gear/use-gear"
import { useTexts } from "@/texts"

/** Between the arrival of the things and the show: where the fields begin. */
const USUAL_HOURS = 2

/** When everything has to be there: at one of these rehearsals with one tap, or another day and hour. Mounted while open. */
export function GearTimeDialog({
  space,
  bringBy,
  setTime,
  onClose,
}: {
  space: SpaceDto
  bringBy: string | null
  setTime: GearActions["setTime"]
  onClose: () => void
}) {
  const t = useTexts("show")
  const words = t.gear.when
  const format = useFormat()
  const { timeZone } = format
  const { data = [] } = useListRehearsalsQuery(space.id)
  const now = useNow()
  const rehearsals = rehearsalsThere(data, space, now)

  // Somebody else can set a time meanwhile, or move the show. The server compares.
  const [seen] = useState({ bringBy, eventAt: space.eventAt })
  const [first] = useState(() =>
    zonedParts(
      new Date(bringBy ?? Date.parse(space.eventAt) - USUAL_HOURS * HOUR),
      timeZone
    )
  )
  const [day, setDay] = useState(first.ymd)
  const [time, setClock] = useState(first.hm)
  const [errors, setErrors] = useState<{ day?: string; time?: string }>({})
  const [failure, setFailure] = useState<unknown>(null)
  const [isSaving, setIsSaving] = useState(false)

  const save = async (next: string | null) => {
    if (isSaving) return
    if (next === bringBy) return onClose()
    setErrors({})
    setFailure(null)
    setIsSaving(true)
    try {
      await setTime(next, seen)
      onClose()
    } catch (error) {
      if (notify.refused(error, t.gear.failed.other)) return onClose()
      if (isConflict(error)) {
        // The page behind it says what it is now.
        notify.failed(error, t.gear.failed.other)
        return onClose()
      }
      setFailure(error)
      setIsSaving(false)
    }
  }
  const submit = () => {
    if (!day) return setErrors({ day: words.missingDay })
    const at = zonedToInstant(day, time, timeZone).toISOString()
    if (at !== bringBy && day < todayYmd(timeZone, now))
      return setErrors({ day: t.problems["time/past"] })
    if (at >= new Date(space.eventAt).toISOString())
      return setErrors({ time: t.problems["gear/after-start"] })
    void save(at)
  }
  const failed =
    failure === null ? undefined : problemMessage(failure, t.gear.failed.other)

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={words.title}
      footer={
        <div className="dialog-buttons w-full">
          <Button variant="outline" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <PendingButton type="submit" form="gear-time" pending={isSaving}>
            {t.common.save}
          </PendingButton>
        </div>
      }
    >
      <form
        id="gear-time"
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        {rehearsals.length > 0 && (
          <div className="grid gap-2">
            {rehearsals.map((r) => (
              <Button
                key={r.id}
                variant="outline"
                onClick={() => void save(new Date(r.startsAt).toISOString())}
                className="justify-start text-left"
              >
                <CalendarCheck data-icon="inline-start" aria-hidden="true" />
                {words.rehearsal({
                  day: format.dayOf(r.startsAt),
                  time: format.time(r.startsAt),
                })}
              </Button>
            ))}
          </div>
        )}
        <fieldset className="min-w-0">
          <legend
            className={rehearsals.length > 0 ? "mb-3 font-semibold" : "sr-only"}
          >
            {words.otherDay}
          </legend>
          {/* The date needs more room than the time. With large text it has a line of its own. */}
          <div className="flex flex-wrap items-start gap-3">
            <div className="grid flex-[3_1_11rem] gap-2">
              <Label htmlFor="gear-day">{words.day}</Label>
              <DateField
                id="gear-day"
                value={day}
                error={errors.day}
                onChange={setDay}
              />
            </div>
            <div className="grid flex-[2_1_6.5rem] gap-2">
              <Label htmlFor="gear-clock">{words.time}</Label>
              <TimeSelect
                id="gear-clock"
                minutes={15}
                value={time}
                onChange={setClock}
                aria-invalid={errors.time ? true : undefined}
                aria-describedby={errors.time ? "gear-clock-error" : undefined}
              />
              <FieldError id="gear-clock-error" message={errors.time} />
            </div>
          </div>
        </fieldset>
        {bringBy && (
          <Button
            variant="ghost"
            onClick={() => void save(null)}
            className="-ml-4 justify-self-start"
          >
            {words.none}
          </Button>
        )}
        <div role="alert" className="empty:hidden">
          <FieldError message={failed} />
        </div>
      </form>
    </ResponsiveDialog>
  )
}
