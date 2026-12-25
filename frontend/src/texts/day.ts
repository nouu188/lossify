/** A day on the club's calendar, for the sentences that name one. `weekday`: 0 = Sunday. `month`: 1 to 12. */
export interface Day {
  weekday: number
  day: number
  month: number
  year: number
}

/** When a rehearsal is. */
export interface When {
  day: Day
  /** "19:00–21:00" */
  time: string
}

/** Up to two months people count days: "7 weeks" next to "48 days" on another page looks like two dates. */
export const weeksIn = (days: number): number | null =>
  Math.abs(days) <= 60 ? null : Math.round(Math.abs(days) / 7)
