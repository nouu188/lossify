import { latePart } from "@/lib/late-part"

/*
 * Parts of the planner that lie further down or behind a switch, and that bring much code of their own: the calendar, the
 * list of hours, the grid of a week. The planner asks for them as soon as it stands.
 */

export const timeFields = latePart(async () => {
  const code = await import("@/pages/show/rehearsals/planner/time-fields")
  return code.TimeFields
})
export const severalTimes = latePart(async () => {
  const code = await import("@/pages/show/rehearsals/planner/several-times")
  return code.SeveralTimes
})
export const everyHour = latePart(async () => {
  const code = await import("@/pages/show/rehearsals/planner/every-hour")
  return code.EveryHour
})
