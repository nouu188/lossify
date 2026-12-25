import { expect, it } from "vitest"

import { backstageDays } from "@/pages/show/pictures/backstage-days"

const picture = (id: string, takenAt: string) => ({ id, takenAt })
const days = (pictures: { id: string; takenAt: string }[]) =>
  backstageDays(pictures, {
    rehearsals: [{ startsAt: "2026-12-26T12:00:00Z" }],
    eventAt: "2027-01-14T12:00:00Z",
    timeZone: "Asia/Ho_Chi_Minh",
  })

it("puts the newest day first and leaves the pictures of a day as they went", () => {
  const found = days([
    picture("b", "2026-12-26T12:30:00Z"),
    picture("c", "2027-01-14T11:00:00Z"),
    picture("a", "2026-12-26T12:00:00Z"),
    picture("d", "2026-12-28T05:00:00Z"),
  ])
  expect(
    found.map(({ key, is, pictures }) => [key, is, pictures.map((p) => p.id)])
  ).toEqual([
    ["2027-01-14", "show", ["c"]],
    ["2026-12-28", "day", ["d"]],
    ["2026-12-26", "rehearsal", ["a", "b"]],
  ])
})

it("counts the night after a show to the show", () => {
  // 01:30 and 06:30 in Vietnam.
  const found = days([
    picture("party", "2027-01-14T18:30:00Z"),
    picture("morning", "2027-01-14T23:30:00Z"),
  ])
  expect(found.map(({ key, is }) => [key, is])).toEqual([
    ["2027-01-15", "day"],
    ["2027-01-14", "show"],
  ])
  // The heading names the evening, not the day after it.
  expect(found[1].at.slice(0, 10)).toBe("2027-01-14")
})
