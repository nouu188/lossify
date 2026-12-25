import { expect, it } from "vitest"

import type { RehearsalDto, SpaceDto } from "@/contracts/api"
import { plannedDays } from "@/pages/show/rehearsals/planner/planned-days"
import { en } from "@/test/setup-texts"

const TZ = "Asia/Ho_Chi_Minh"
const cover = { ink: "lacquer", motif: "rays" }
const space = {
  eventAt: "2027-01-14T12:30:00.000Z",
  cover,
} as unknown as SpaceDto
const NOW = Date.parse("2026-12-24T05:00:00.000Z")
const at = (id: string, startsAt: string) =>
  ({
    id,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 7_200_000).toISOString(),
  }) as unknown as RehearsalDto
const rehearsals = [
  at("a", "2026-12-26T12:00:00.000Z"),
  at("b", "2026-12-26T02:00:00.000Z"),
  // Already the 29th here.
  at("c", "2026-12-28T17:30:00.000Z"),
  at("over", "2026-12-20T12:00:00.000Z"),
]
const said = (rehearsal?: RehearsalDto) =>
  [
    ...plannedDays(en.show.rehearsals.calendar, {
      space,
      rehearsal,
      rehearsals,
      now: NOW,
      timeZone: TZ,
    }),
  ].map(([ymd, mark]) => [ymd, mark.said.replaceAll("\u00a0", " ")])

it("marks the days of the other rehearsals that are ahead, and the day of the show", () => {
  expect(said()).toEqual([
    ["2026-12-26", "Sat 26 Dec, 2 rehearsals"],
    ["2026-12-29", "Tue 29 Dec, 1 rehearsal"],
    ["2027-01-14", "Thu 14 Jan, the show"],
  ])
})

it("leaves out the rehearsal that is being changed", () => {
  expect(said(rehearsals[2]).map(([ymd]) => ymd)).toEqual([
    "2026-12-26",
    "2027-01-14",
  ])
})
