import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import {
  all,
  atStart,
  count,
  day,
  first,
  month,
  span,
  weekday,
} from "@/texts/en/words"
import { unbroken } from "@/texts/say"

const PARTS = {
  all: "All day",
  morning: "Morning",
  noon: "Noon",
  afternoon: "Afternoon",
  evening: "Evening",
}
type Part = keyof typeof PARTS
/** Monday to Sunday. */
interface Week {
  first: Day
  last: Day
}
/** `name`: whose free time it is. null: the reader's own. */
interface Whose {
  name: string | null
}

const forWhom = ({ name }: Whose) => (name === null ? "" : `, for ${name}`)
/** "4–10 Jan" */
const weekOf = ({ first, last }: Week) => unbroken(span(first, last))
/** "last week", seen from week `n`. `before`: any other week, by its dates. */
const weekBefore = (n: number, before: Week | null) =>
  before ? weekOf(before) : n === 0 ? "last week" : "this week"
/** "next week", "4–10 Jan" */
const weekFromNow = (n: number, week: Week) =>
  ["this week", "next week"][n] ?? weekOf(week)
/** "Wed 23 Dec, evening", "all of Sun 27 Dec" */
const partOfDay = ({ day: d, part }: { day: Day; part: Part }) =>
  part === "all" ? `all of ${day(d)}` : `${day(d)}, ${part}`
const spokenPart = (part?: Part) =>
  part ? `, ${PARTS[part].toLowerCase()}` : ""

/** Free time on one day, in the order of the day. `time`: "19:00–21:00", "22:00–01:00 (+1)" */
export interface TimesOfDay {
  day: Day
  times: (Part | { time: string })[]
}
/** Days that belong in one sentence. `weeks`: for so many weeks from Monday `from` on, or null for single days. */
export interface HelpedDays {
  weeks: { count: number; from: Day } | null
  days: TimesOfDay[]
}
/** No line ends between a day and what is said next to it. */
const onDay = (name: string, times: TimesOfDay["times"]) =>
  `${unbroken(name)}\u00a0${all(
    times.map((time) =>
      unbroken(typeof time === "string" ? PARTS[time].toLowerCase() : time.time)
    )
  )}`
const onDays = ({ weeks, days }: HelpedDays) =>
  `${weeks ? ` for ${count(weeks.count, "week")} from ${unbroken(`${weeks.from.day} ${month(weeks.from)}`)}` : ""}: ${days
    .map(({ day: d, times }) => onDay(weeks ? weekday(d) : day(d), times))
    .join(", ")}`

const changed = (changes: number) =>
  changes > 1 ? `${count(changes, "change")} to ` : ""

/**
 * The week in which people mark when they are free. A "time" is one stretch of free time, such as 18:00–21:00. An admin
 * uses the same week for somebody else, so nothing on it says "you".
 */
export const freeTime = {
  /** Stands in `shared.state.notLoaded`. */
  what: "free time",
  how: ({ isTouch }: { isTouch: boolean }) =>
    `Choose the free hours, or drag ${isTouch ? "sideways across several days" : "across several"}. Choose an hour on the left for half hours.`,
  /** Only spoken. */
  howByKeyboard:
    "Use the arrow keys to move, Page Up and Page Down for the next part of the day, space to mark, and Shift with an arrow key to mark several. Home leads to the hour at the start of the row, and space opens its half hours.",
  /** For a device in another time zone. `zone`: "Europe/Berlin", null for Vietnam. `offset`: "GMT+1" */
  zone: ({ zone, offset }: { zone: string | null; offset: string }) =>
    `Times are in ${zone ?? "Vietnam time"} (${offset}).`,
  saved: "Saved",
  /** `changes`: how many wait to be saved, 1 when left out. */
  notSaved: ({ name, changes = 1 }: Whose & { changes?: number }) =>
    `Couldn't save ${changed(changes)}${name === null ? "your" : `${name}'s`} free time.`,
  offline: ({ name, changes = 1 }: Whose & { changes?: number }) =>
    `You're offline, so ${changed(changes)}${name === null ? "your" : `${name}'s`} free time ${changes > 1 ? "weren't" : "wasn't"} saved.`,

  /** The switch above the hours, only spoken. */
  which: "Which week?",
  /** `n` weeks from now. */
  week: (n: number) =>
    ["This week", "Next week"][n] ?? `In ${count(n, "week")}`,
  /** Said behind a week that has a tick. */
  filledIn: "filled in",
  weekdayEvenings: "Weekday evenings",
  /** Takes over a week for week `n`. `before`: its dates, if it is not the one before this week or next week. */
  sameAs: ({ n, before }: { n: number; before: Week | null }) =>
    `Same as ${weekBefore(n, before)}`,
  /** `weeks`: how many later ones have nothing in them. */
  copyTo: ({ weeks }: { weeks: number }) =>
    `Copy to the ${weeks === 1 ? "empty week" : `${weeks} empty weeks`}`,
  /** Leads from week `n` to the one behind it. */
  goOn: (n: number): string =>
    n === 0 ? "Go to next week" : "Go to the week after",

  /** After a change that has "Undo". */
  done: {
    days: ({ days, name }: { days: Day[] } & Whose) =>
      `Changed ${days.length === 1 ? day(days[0]) : count(days.length, "day")}${forWhom({ name })}`,
    marked: ({ name, ...what }: { day: Day; part: Part } & Whose) =>
      `Marked ${partOfDay(what)}${forWhom({ name })}`,
    cleared: ({ name, ...what }: { day: Day; part: Part } & Whose) =>
      `Cleared ${partOfDay(what)}${forWhom({ name })}`,
    weekdayEvenings: (whose: Whose) =>
      `Marked the weekday evenings${forWhom(whose)}`,
    sameAs: ({ n, before, name }: { n: number; before: Week | null } & Whose) =>
      `Added the times of ${weekBefore(n, before)}${forWhom({ name })}`,
    copied: ({ weeks, name }: { weeks: Week[] } & Whose) =>
      `Filled in ${all(weeks.map(weekOf))}${forWhom({ name })}`,
    /** `n`: 0 for this week. */
    week: ({ n, week, name }: { n: number; week: Week } & Whose) =>
      `Cleared ${weekFromNow(n, week)}${forWhom({ name })}`,
    saved: ({ days, name }: { days: Day[] } & Whose) =>
      `Saved ${all(days.map(weekday))}${forWhom({ name })}`,
  },

  parts: PARTS,
  /** Heads the column of the hours, only spoken. */
  hour: "Hour",
  /** Above a column. */
  columnDay: ({ day: d, isToday }: { day: Day; isToday: boolean }) =>
    isToday ? "Today" : weekday(d),
  over: "Over",
  overFree: "Over, marked as free",
  /** Spoken names in the week. */
  spoken: {
    day: ({ day: d, isToday }: { day: Day; isToday: boolean }) =>
      `${isToday ? "Today" : weekday(d)} ${d.day} ${month(d)}, set exact times`,
    /** `from`, `to`: "18:00". `part`: for the heading of a part of the day. */
    cell: ({
      day: d,
      part,
      from,
      to,
    }: {
      day: Day
      part?: Part
      from: string
      to: string
    }) =>
      `${day(d)}${spokenPart(part)}${part === "all" ? "" : `, ${from}–${to}`}`,
    /** A button at the left of a row, "17–18" or "Noon 12–13". It opens the two halves of that hour and closes them. */
    halves: (hour: string) => `${hour}, half hours`,
    /** Behind the name of half an hour that is only free in parts. */
    some: (times: { from: string; to: string }[]) =>
      `free ${all(times.map(({ from, to }) => `${from}–${to}`))}, change times`,
    /** The same behind the name of a whole hour. */
    someHalves: (times: { from: string; to: string }[]) =>
      `free ${all(times.map(({ from, to }) => `${from}–${to}`))}, open half hours`,
    /** What a day is like after a change. */
    now: ({
      day: d,
      times,
    }: {
      day: Day
      times: { from: string; to: string }[]
    }) =>
      times.length > 0
        ? `${day(d)}: free ${all(times.map(({ from, to }) => `${from}–${to}`))}.`
        : `${day(d)}: no free time.`,
  },

  /** The times of one day, to the quarter of an hour. */
  dialog: {
    question: "Free from when to when?",
    none: "Not free on this day.",
    /** `n`: 1 for the first one. */
    time: (n: number) => `Free time ${n}`,
    from: "From",
    to: "To",
    remove: ({ from, to }: { from: string; to: string }) =>
      `Remove ${from}–${to}`,
    /** `isFirst`: there is none yet. */
    add: ({ isFirst }: { isFirst: boolean }): string =>
      isFirst ? "Add a time" : "Add another time",
    save: "Save times",
    saveNone: "Save as not free",
    /** Above the days of the week. */
    also: "Also free then on",
    /** Under a time of today. */
    over: "That time is over",
  },

  /** Somebody else's free time, for the admin who fills it in. `by`: names, or "a former member". */
  fill: {
    question: ({ name }: { name: string }) => `When is ${name} free?`,
    /** `isInvited`: they have not joined yet, and see nothing before that. */
    howTo: ({ name, isInvited }: { name: string; isInvited: boolean }) =>
      `Changes are saved as you make them. ${isInvited ? `Once they join, ${name}` : name} can see that you added this, and can change it.`,
    /** Buttons. `start`: right beside words about free time. `change`: some is marked already. */
    start: "Mark it for them",
    full: "Mark free time for them",
    change: "Change free time for them",
    nobodyYet: "No free time marked yet",
    byThem: ({ name }: { name: string }) => `${name} marked this`,
    /** Over a week that is empty, when they have marked another one. `n`: 0 for this week. */
    notThatWeek: ({ name, n, week }: { name: string; n: number; week: Week }) =>
      `${name} hasn't marked ${weekFromNow(n, week)}`,
    /** `changed`: something was taken away, not only added. */
    byOther: ({ by, changed }: { by: string[]; changed: boolean }) =>
      `${changed ? "Changed" : "Added"} by ${first(by, 3)}`,
    putBack: "Put it back",
    putBackDone: ({ name }: Whose) =>
      `${name === null ? "Free" : `${name}'s free`} time is back as it was`,
    /** `of`: how many people there are to go through. */
    step: ({ n, of }: { n: number; of: number }): ReactNode =>
      `Person ${n} of ${of}`,
    stepSpoken: ({ n, of }: { n: number; of: number }) =>
      `Person ${n} of ${of}, choose someone else`,
    /** In the list of people. */
    done: ({ name }: { name: string }) => `${name}, done`,
    next: "Next person",
  },

  /** What admins changed in the reader's own free time. */
  helped: {
    note: ({ by, changed }: { by: string[]; changed: boolean }) =>
      `${atStart(first(by, 3))} ${changed ? "changed your free time" : "marked free time for you"}.`,
    added: (days: HelpedDays) => `Added${onDays(days)}`,
    removed: (days: HelpedDays) => `Removed${onDays(days)}`,
    right: "That's right",
    /** In the place of the note, once the reader has changed all of it on the board. */
    changed: "Your changes are saved.",
    /** Leads to the week itself. */
    review: "Check it",
  },
}
