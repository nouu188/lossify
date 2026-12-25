import { expect, it } from "vitest"

import { addDaysYmd } from "@/contracts/logic"
import { createFormatter } from "@/lib/format"
import { aTime } from "@/pages/availability/free-time.fixture"
import { helpedDays } from "@/pages/availability/helped-days"
import { en } from "@/test/setup-texts"

const said = (...times: ReturnType<typeof aTime>[]) =>
  helpedDays(times, createFormatter(en.core.dates, "Asia/Ho_Chi_Minh")).map(
    ({ weeks, days }) => ({
      ...(weeks && {
        weeks: `${weeks.count} from ${weeks.from.day}/${weeks.from.month}`,
      }),
      days: days.map(({ day, times }) => [`${day.day}/${day.month}`, ...times]),
    })
  )
const DAY = "2026-12-26"
const MORNING = aTime(DAY, "07:00", "12:00")
const EVENING = aTime(DAY, "18:00", "22:00")

it("calls a part of the day by its name", () => {
  expect(said(MORNING, EVENING)).toEqual([
    { days: [["26/12", "morning", "evening"]] },
  ])
})

it("calls the hours that people are asked for the whole day, and nothing else", () => {
  expect(said(aTime(DAY, "07:00", "22:00"))).toEqual([
    { days: [["26/12", "all"]] },
  ])
  expect(said(aTime(DAY, "07:00", "21:00"))).toEqual([
    { days: [["26/12", { time: "07:00–21:00" }]] },
  ])
})

it("gives other hours as they are, beside a part of the day too", () => {
  expect(said(MORNING, aTime(DAY, "18:00", "20:30"))).toEqual([
    { days: [["26/12", "morning", { time: "18:00–20:30" }]] },
  ])
})

it("puts a time past midnight on the day it starts on", () => {
  const late = {
    startsAt: aTime(DAY, "22:00", "23:00").startsAt,
    endsAt: aTime("2026-12-27", "01:00", "02:00").startsAt,
  }
  expect(said(late, aTime("2026-12-27", "07:00", "12:00"))).toEqual([
    {
      days: [
        ["26/12", { time: "22:00–01:00 (+1)" }],
        ["27/12", "morning"],
      ],
    },
  ])
})

it("says each day of a time that goes on over several", () => {
  const { startsAt } = aTime(DAY, "18:00", "19:00")
  const { endsAt } = aTime("2026-12-28", "11:00", "12:00")
  expect(said({ startsAt, endsAt })).toEqual([
    {
      days: [
        ["26/12", { time: "18:00–24:00" }],
        ["27/12", { time: "00:00–24:00" }],
        ["28/12", { time: "00:00–12:00" }],
      ],
    },
  ])
})

it("says four equal weeks in one line, and a day of its own by its date", () => {
  const weekly = (ymd: string, from: string, to: string) =>
    [0, 7, 14, 21].map((days) => aTime(addDaysYmd(ymd, days), from, to))
  const times = [
    ...weekly("2026-12-28", "07:00", "09:00"),
    ...weekly("2026-12-31", "18:00", "22:00"),
    aTime(DAY, "13:00", "18:00"),
  ].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  expect(said(...times)).toEqual([
    {
      weeks: "4 from 28/12",
      days: [
        ["28/12", { time: "07:00–09:00" }],
        ["31/12", "evening"],
      ],
    },
    { days: [["26/12", "afternoon"]] },
  ])
})

it("only joins weeks that follow each other with the same hours", () => {
  expect(
    said(
      aTime("2026-12-28", "18:00", "22:00"),
      aTime("2027-01-04", "18:00", "21:00"),
      aTime("2027-01-18", "18:00", "21:00")
    )
  ).toEqual([
    {
      days: [
        ["28/12", "evening"],
        ["4/1", { time: "18:00–21:00" }],
        ["18/1", { time: "18:00–21:00" }],
      ],
    },
  ])
})
