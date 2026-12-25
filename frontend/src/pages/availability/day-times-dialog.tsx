import { type FormEvent, useId, useState } from "react"
import { Plus, X } from "lucide-react"

import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { TimeSelect } from "@/components/shared/time-select"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Toggle } from "@/components/ui/toggle"
import { type Interval, todayYmd, zonedToInstant } from "@/contracts/logic"
import { why } from "@/contracts/problems"
import { useNow } from "@/hooks/use-now"
import { dayOfYmd } from "@/lib/month-grid"
import { cn } from "@/lib/utils"
import { clockOf, usualTime } from "@/pages/availability/free-hours"
import { useTexts } from "@/texts"

interface Row {
  key: number
  from: string
  to: string
  /** For FieldError. */
  error?: string
}

/** All free time of one day, to the quarter of an hour. For what does not fit whole hours. */
export function DayTimesDialog({
  open,
  onOpenChange,
  ymd,
  week,
  times,
  timeZone,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ymd: string
  /** The seven days on the board. */
  week: string[]
  /** What is free on this day, as far as it is ahead. */
  times: Interval[]
  timeZone: string
  /** The first day becomes what is written here. On the others they are free at the same hours, too. */
  onSave: (days: { ymd: string; times: Interval[] }[]) => void
}) {
  const texts = useTexts()
  const t = texts.freeTime.dialog
  const now = useNow()
  const today = todayYmd(timeZone, now)
  const formId = useId()
  const newRow = (key: number): Row => {
    const { from, to } = usualTime(ymd, timeZone, now)
    return { key, from, to }
  }
  const [rows, setRows] = useState<Row[]>(() =>
    times.length > 0
      ? times.map((time, key) => ({ key, ...clockOf(time, timeZone) }))
      : usualTime(ymd, timeZone, now).isOver
        ? []
        : [newRow(0)]
  )
  const [also, setAlso] = useState<string[]>([])

  const edit = (key: number, change: Partial<Row>) =>
    setRows((all) =>
      all.map((row) =>
        row.key === key ? { ...row, error: undefined, ...change } : row
      )
    )

  const timesOn = (ymd: string): Interval[] =>
    rows.map(({ from, to }) => ({
      start: zonedToInstant(ymd, from, timeZone).getTime(),
      end: zonedToInstant(ymd, to, timeZone).getTime(),
    }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const now = Date.now()
    const isAhead = ({ end }: Interval) => end > now
    const own = timesOn(ymd)
    const checked = rows.map((row, i) => ({
      ...row,
      error:
        own[i].end <= own[i].start
          ? why("time/end-first")
          : isAhead(own[i])
            ? undefined
            : t.over,
    }))
    if (checked.some(({ error }) => error)) return setRows(checked)
    onSave(
      [ymd, ...(rows.length > 0 ? also : [])].map((ymd) => ({
        ymd,
        times: timesOn(ymd).filter(isAhead),
      }))
    )
    onOpenChange(false)
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={texts.dates.day(dayOfYmd(ymd))}
      description={t.question}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {texts.common.cancel}
          </Button>
          <Button type="submit" form={formId}>
            {rows.length > 0 ? t.save : t.saveNone}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={submit}
        className="grid gap-4 pb-2"
      >
        {rows.length === 0 && <p>{t.none}</p>}
        {rows.map((row, i) => (
          <div
            key={row.key}
            role="group"
            aria-label={t.time(i + 1)}
            className="@container grid gap-1.5"
          >
            {/* With very large text the end stands under the start, or neither could be read. */}
            <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 @max-[16rem]:grid-cols-[1fr_auto]">
              <div className="grid gap-1.5">
                <Label htmlFor={`${formId}-from-${row.key}`}>{t.from}</Label>
                <TimeSelect
                  id={`${formId}-from-${row.key}`}
                  value={row.from}
                  minutes={15}
                  aria-invalid={row.error ? true : undefined}
                  onChange={(from) => edit(row.key, { from })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${formId}-to-${row.key}`}>{t.to}</Label>
                <TimeSelect
                  id={`${formId}-to-${row.key}`}
                  end={{ of: row.from, maxHours: 24 }}
                  value={row.to}
                  minutes={15}
                  aria-invalid={row.error ? true : undefined}
                  aria-describedby={
                    row.error ? `${formId}-error-${row.key}` : undefined
                  }
                  onChange={(to) => edit(row.key, { to })}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="@max-[16rem]:col-start-2 @max-[16rem]:row-start-1"
                aria-label={t.remove(row)}
                onClick={() =>
                  setRows(rows.filter(({ key }) => key !== row.key))
                }
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div role="alert">
              <FieldError
                id={`${formId}-error-${row.key}`}
                message={row.error}
                className="text-sm"
              />
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="ghost"
          className="-ml-2 justify-self-start"
          onClick={() =>
            setRows([
              ...rows,
              newRow(Math.max(-1, ...rows.map((r) => r.key)) + 1),
            ])
          }
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          {t.add({ isFirst: rows.length === 0 })}
        </Button>
        {rows.length > 0 && (
          <div className="grid gap-2 border-t pt-4">
            <p id={`${formId}-also`} className="text-sm font-medium">
              {t.also}
            </p>
            <div
              role="group"
              aria-labelledby={`${formId}-also`}
              className="@container grid grid-cols-7 gap-1"
            >
              {week.map((day) => (
                <Toggle
                  key={day}
                  aria-label={texts.dates.day(dayOfYmd(day))}
                  pressed={day === ymd || also.includes(day)}
                  disabled={day === ymd || day < today}
                  onPressedChange={(isOn) =>
                    setAlso(
                      isOn ? [...also, day] : also.filter((ymd) => ymd !== day)
                    )
                  }
                  className={cn(
                    "h-10 min-w-0 border-input px-0 text-[length:min(0.875rem,4cqi)] font-semibold aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary pointer-coarse:min-w-0",
                    day === ymd && "disabled:opacity-100"
                  )}
                >
                  {texts.dates.weekday(dayOfYmd(day))}
                </Toggle>
              ))}
            </div>
          </div>
        )}
      </form>
    </ResponsiveDialog>
  )
}
