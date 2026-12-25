import { describe, expect, it } from "vitest"

import type { RehearsalDto } from "@/contracts/api"
import { rehearsalWarnings } from "@/contracts/logic"
import { otherShowsBookings, toBooking } from "@/pages/show/rehearsals/bookings"

const at = (hm: string) => Date.parse(`2026-12-25T${hm}:00Z`)
const rehearsal = (id: string, spaceId: string, calledMemberIds: string[]) =>
  ({
    id,
    spaceId,
    startsAt: "2026-12-25T12:00:00Z",
    endsAt: "2026-12-25T14:00:00Z",
    location: "Phòng CLB",
    calledMemberIds,
  }) as RehearsalDto
const evening = { start: at("12:00"), end: at("14:00") }

describe("otherShowsBookings", () => {
  it("names the show when the caller can open it", () => {
    const bookings = otherShowsBookings(
      [rehearsal("r1", "acoustic", ["an"])],
      new Map([["an", [evening]]])
    )
    expect(bookings).toEqual([toBooking(rehearsal("r1", "acoustic", ["an"]))])
  })

  it("recognises two readable rehearsals in one busy time", () => {
    const late = {
      ...rehearsal("r2", "farewell", ["an"]),
      startsAt: "2026-12-25T14:00:00Z",
      endsAt: "2026-12-25T15:00:00Z",
    }
    const busy = new Map([["an", [{ start: at("12:00"), end: at("15:00") }]]])
    expect(
      otherShowsBookings([rehearsal("r1", "acoustic", ["an"]), late], busy).map(
        (b) => b.id
      )
    ).toEqual(["r1", "r2"])
  })

  it("keeps the times of shows the caller cannot open, one booking for everybody busy then", () => {
    const later = { start: at("15:00"), end: at("16:00") }
    const busy = new Map([
      ["an", [evening, later]],
      ["lan", [evening]],
      ["duy", []],
    ])
    expect(otherShowsBookings([], busy)).toMatchObject([
      { spaceId: "", ...evening, calledMemberIds: ["an", "lan"] },
      { spaceId: "", ...later, calledMemberIds: ["an"] },
    ])
  })

  it("does not take a readable rehearsal at the same time for one that calls somebody else", () => {
    const bookings = otherShowsBookings(
      [rehearsal("r1", "acoustic", ["lan"])],
      new Map([["an", [evening]]])
    )
    expect(bookings.map((b) => [b.spaceId, b.calledMemberIds])).toEqual([
      ["acoustic", ["lan"]],
      ["", ["an"]],
    ])
  })

  it("makes the warning about being called twice work without knowing the show", () => {
    const mine = {
      ...toBooking(rehearsal("mine", "tinhca", ["an", "lan"])),
      fullCast: true,
      songIds: [],
    }
    const others = otherShowsBookings([], new Map([["an", [evening]]]))
    const slotsByMember = { an: [evening], lan: [evening] }
    expect(
      rehearsalWarnings(mine, {
        others,
        slotsByMember,
        now: 0,
        showAt: at("23:00"),
      })
    ).toMatchObject([{ type: "double-booked", memberIds: ["an"], spaceId: "" }])
  })
})
