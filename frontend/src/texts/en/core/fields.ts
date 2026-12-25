import type { Day } from "@/texts/day"
import { month } from "@/texts/en/words"

/** The fields that ask for a day or a time, wherever they stand. */
export const fields = {
  /** In an empty field, and the name of the calendar that opens from it. */
  chooseDate: "Choose a date",
  /** Somebody typed something else. */
  wrongDate: "That isn't a date. Type the day first, like 26/12.",
  /** 31/2. The 29th needs its year. */
  noSuchDay: (d: Omit<Day, "weekday">) =>
    `There's no ${d.day} ${month(d)}${d.day === 29 ? ` ${d.year}` : ""}.`,
  previousMonth: "Previous month",
  nextMonth: "Next month",
  /** While the calendar shows the twelve months of a year. */
  previousYear: "Previous year",
  nextYear: "Next year",
  /** Said after the name of the month, which is a button. */
  chooseMonth: "choose a month",
  /** Brings the calendar back to the month that is now. */
  today: "Today",
  /** The name of the list of times. */
  times: "Choose a time",
}
