import { type FormEvent, useMemo, useState } from "react"
import type { CalendarEvent } from "@schedule-x/calendar"

import { Clock3, Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useAppDispatch } from "@/app/hooks"
import {
  availabilityAdded,
  availabilityRemoved,
  availabilityUpdated,
} from "@/features/space-planning/planning-slice"
import {
  ActivityField,
  ActivityCalendar,
  toCalendarDate,
} from "@/pages/spaces/space/components/activity/shared"

export interface AvailabilityFormValues {
  date: string
  start: string
  end: string
}

const initialForm: AvailabilityFormValues = {
  date: "2026-08-18",
  start: "18:00",
  end: "20:00",
}

function availabilityTimeRange(calendarEvent: CalendarEvent) {
  const formatOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
  }

  return `${calendarEvent.start.toLocaleString("en-US", formatOptions)}–${calendarEvent.end.toLocaleString("en-US", formatOptions)}`
}

function AvailabilityBadge({
  calendarEvent,
}: {
  calendarEvent: CalendarEvent
}) {
  const timeRange = availabilityTimeRange(calendarEvent)

  return (
    <div
      className="availability-event-badge"
      title={`Free time · ${timeRange}`}
    >
      <div className="min-w-0">
        <p className="truncate font-semibold">Free time</p>
        <p className="flex items-center gap-1 text-[11px] opacity-80">
          <Clock3 className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{timeRange}</span>
        </p>
      </div>
    </div>
  )
}

function MonthAvailabilityBadge({
  calendarEvent,
}: {
  calendarEvent: CalendarEvent
}) {
  const timeRange = availabilityTimeRange(calendarEvent)

  return (
    <div
      className="availability-event-badge availability-event-badge--month"
      title={`Free time · ${timeRange}`}
    >
      <span className="font-medium">Free</span>
      <span className="ml-auto text-[10px] opacity-75">{timeRange}</span>
    </div>
  )
}

const availabilityCalendarComponents = {
  timeGridEvent: AvailabilityBadge,
  monthGridEvent: MonthAvailabilityBadge,
}

export function AvailabilityPanel({
  spaceId,
  memberId,
  slots,
  memberName,
  formatDateTime,
  formatTimeRange,
}: {
  spaceId: string
  memberId: string
  slots: { id: string; start: string; end: string }[]
  memberName: string
  formatDateTime: (value: string) => string
  formatTimeRange: (start: string, end: string) => string
}) {
  const dispatch = useAppDispatch()
  const [form, setForm] = useState(initialForm)
  const [note, setNote] = useState<string | null>(null)
  const events = useMemo<CalendarEvent[]>(
    () =>
      slots.map((slot) => ({
        id: slot.id,
        title: `${memberName} is free`,
        start: toCalendarDate(slot.start),
        end: toCalendarDate(slot.end),
        calendarId: "availability",
        _options: { disableDND: true, disableResize: true },
      })),
    [memberName, slots]
  )

  function addAvailability(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form.end <= form.start) return

    const start = `${form.date}T${form.start}:00+07:00`
    const end = `${form.date}T${form.end}:00+07:00`
    const connectedSlots = slots.filter(
      (slot) => slot.start <= end && slot.end >= start
    )

    if (
      connectedSlots.some((slot) => slot.start === start && slot.end === end)
    ) {
      setNote("That free-time slot is already on your schedule.")
      return
    }

    if (connectedSlots.length > 0) {
      const sortedSlots = [...connectedSlots].sort((a, b) =>
        a.start.localeCompare(b.start)
      )
      const primarySlot = sortedSlots[0]
      const mergedStart = [
        start,
        ...connectedSlots.map((slot) => slot.start),
      ].sort()[0]
      const mergedEnd = [end, ...connectedSlots.map((slot) => slot.end)]
        .sort()
        .at(-1)

      dispatch(
        availabilityUpdated({
          id: primarySlot.id,
          changes: { start: mergedStart, end: mergedEnd },
        })
      )
      sortedSlots.slice(1).forEach((slot) => {
        dispatch(availabilityRemoved(slot.id))
      })
      setNote(
        "Your overlapping free time was merged into one availability slot."
      )
      setForm(initialForm)
      return
    }

    dispatch(
      availabilityAdded({
        id: `availability-${Date.now()}`,
        spaceId,
        memberId,
        start,
        end,
        createdAt: new Date().toISOString(),
      })
    )
    setNote("Free time added to your schedule.")
    setForm(initialForm)
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Card>
        <CardHeader>
          <CardTitle>Your free time</CardTitle>
          <CardDescription>
            Add only times you can commit to. The rehearsal admin will use these
            slots when finding a session for each song.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActivityCalendar
            events={events}
            initialDate="2026-08-11"
            customComponents={availabilityCalendarComponents}
          />
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Add a free-time slot</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={addAvailability}>
              <ActivityField label="Date">
                <Input
                  type="date"
                  value={form.date}
                  onChange={(event) =>
                    setForm({ ...form, date: event.target.value })
                  }
                  required
                />
              </ActivityField>
              <div className="grid grid-cols-2 gap-3">
                <ActivityField label="From">
                  <Input
                    type="time"
                    value={form.start}
                    onChange={(event) =>
                      setForm({ ...form, start: event.target.value })
                    }
                    required
                  />
                </ActivityField>
                <ActivityField label="To">
                  <Input
                    type="time"
                    value={form.end}
                    onChange={(event) =>
                      setForm({ ...form, end: event.target.value })
                    }
                    required
                  />
                </ActivityField>
              </div>
              {form.end <= form.start && (
                <p className="text-xs text-destructive">
                  End time must be after start time.
                </p>
              )}
              {note && (
                <p className="text-xs text-muted-foreground" role="status">
                  {note}
                </p>
              )}
              <Button
                type="submit"
                className="w-full"
                disabled={form.end <= form.start}
              >
                <Plus data-icon="inline-start" />
                Add free time
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{slots.length} submitted slots</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {slots.map((slot) => (
              <div
                key={slot.id}
                className="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
              >
                <p className="text-xs leading-5">
                  {formatDateTime(slot.start)}
                  <br />
                  <span className="text-muted-foreground">
                    {formatTimeRange(slot.start, slot.end)}
                  </span>
                </p>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove free time on ${formatDateTime(slot.start)}`}
                  onClick={() => dispatch(availabilityRemoved(slot.id))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
