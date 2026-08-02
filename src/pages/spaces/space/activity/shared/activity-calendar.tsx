import { type ComponentProps, useEffect, useState } from "react"
import {
  createViewDay,
  createViewMonthGrid,
  createViewWeek,
  type CalendarEvent,
} from "@schedule-x/calendar"
import { createEventsServicePlugin } from "@schedule-x/events-service"
import { ScheduleXCalendar, useCalendarApp } from "@schedule-x/react"
import "@schedule-x/theme-default/dist/index.css"

import { useTheme } from "@/components/theme-provider"

const dayBoundaries = { start: "00:00", end: "24:00" }
const weekOptions = { gridHeight: 1920, gridStep: 60 as const }

type ActivityCalendarProps = {
  events: CalendarEvent[]
  initialDate: string
  customComponents?: ComponentProps<
    typeof ScheduleXCalendar
  >["customComponents"]
}

/**
 * Shared Schedule-X configuration. Panels own event mapping and any custom
 * rendering, while this component owns infrastructure and theme synchronisation.
 */
export function ActivityCalendar({
  events,
  initialDate,
  customComponents,
}: ActivityCalendarProps) {
  const eventsService = useState(() => createEventsServicePlugin())[0]
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === "dark"
  const calendar = useCalendarApp(
    {
      views: [createViewDay(), createViewWeek(), createViewMonthGrid()],
      selectedDate: Temporal.PlainDate.from(initialDate),
      timezone: "Asia/Ho_Chi_Minh",
      locale: "en-US",
      isDark,
      dayBoundaries,
      weekOptions,
      calendars: {
        schedule: { colorName: "blue", label: "Other song session" },
        availability: { colorName: "green", label: "Free time" },
      },
      events,
    },
    [eventsService]
  )

  useEffect(() => {
    if (calendar) {
      eventsService.set(events)
    }
  }, [calendar, events, eventsService])

  useEffect(() => {
    calendar?.setTheme(isDark ? "dark" : "light")
  }, [calendar, isDark])

  return (
    <div className="schedule-calendar h-[720px] overflow-hidden rounded-lg border bg-background sm:h-[760px]">
      <ScheduleXCalendar
        calendarApp={calendar}
        customComponents={customComponents}
      />
    </div>
  )
}
