import { expect, it } from "vitest"

import type { RehearsalDto } from "@/contracts/api"
import { rehearsalsThere } from "@/pages/show/gear/rehearsals-there"

const at = (startsAt: string, location = "Hội trường A") =>
  ({ id: startsAt, startsAt, location }) as RehearsalDto

it("offers the last rehearsals at the venue in the week before, the latest first", () => {
  const show = { eventAt: "2027-01-14T12:30:00.000Z", venue: "hội trường a " }
  const now = Date.parse("2027-01-09T00:00:00.000Z")
  expect(
    rehearsalsThere(
      [
        at("2027-01-06T12:00:00.000Z"),
        at("2027-01-10T12:00:00.000Z"),
        at("2027-01-11T12:00:00.000Z", "Phòng CLB"),
        at("2027-01-11T13:00:00.000Z"),
        at("2027-01-12T12:00:00.000Z"),
        at("2027-01-13T12:00:00.000Z"),
        at("2027-01-15T12:00:00.000Z"),
      ],
      show,
      now
    ).map((r) => r.id)
  ).toEqual([
    "2027-01-13T12:00:00.000Z",
    "2027-01-12T12:00:00.000Z",
    "2027-01-11T13:00:00.000Z",
  ])
})
