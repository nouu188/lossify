import { describe, expect, it } from "vitest"

import type { GearChange } from "@/app/api/endpoints/gear"
import {
  asBefore,
  isOnList,
  withAnswer,
  withAtVenue,
  withNote,
  without,
  withPeople,
  withTaken,
  withThing,
  withTick,
  withTime,
} from "@/app/api/gear-changes"
import { aGear, aThing, bringer } from "@/pages/show/gear/gear.fixture"

const me = { memberId: "me", name: "Tam Lê" }
const gear = aGear(
  [
    aThing("Guitar", {
      bringers: [bringer("an", "yes"), bringer("chi", "no")],
    }),
    aThing("Bass"),
  ],
  { off: ["Cajon"] }
)
const guitar = (list: typeof gear) => list.things[0]

describe("a change on the screen", () => {
  it("is the same when it is done twice", () => {
    const changes: GearChange[] = [
      withPeople([{ thing: "Bass", memberIds: ["an", "me"] }], me),
      withAtVenue("Guitar", true),
      withNote("Bass", "4 dây"),
      withTick("Bass", true),
      withAnswer("Guitar", "an", "no", me),
      withTaken("Guitar", "duy"),
      withTime("2027-01-14T09:00:00.000Z"),
      without("Guitar"),
      withThing("Cajon"),
      withThing("Micro"),
    ]
    for (const change of changes) {
      const once = change(gear)
      expect(once).not.toEqual(gear)
      expect(change(once)).toEqual(once)
    }
  })

  it("keeps the answers of those who stay, and says yes for an admin who chooses themselves", () => {
    expect(
      guitar(
        withPeople([{ thing: "Guitar", memberIds: ["an", "me"] }], me)(gear)
      )
    ).toMatchObject({
      isOpen: false,
      bringers: [bringer("an", "yes"), bringer("me", "yes")],
    })
  })

  it("asks an admin who chooses themselves among several things at once", () => {
    const [, bass] = withPeople(
      [
        { thing: "Guitar", memberIds: ["an"] },
        { thing: "Bass", memberIds: ["me"] },
      ],
      me
    )(gear).things
    expect(bass.bringers).toEqual([bringer("me")])
  })

  it("takes the people off what is at the venue, and it is not open any more", () => {
    expect(guitar(withAtVenue("Guitar", true)(gear))).toMatchObject({
      atVenue: true,
      isOpen: false,
      bringers: [],
    })
  })

  it("lets a member take what somebody can't bring, in their place", () => {
    expect(guitar(withTaken("Guitar", "duy")(gear))).toMatchObject({
      isOpen: false,
      bringers: [bringer("an", "yes"), bringer("duy", "yes")],
    })
  })

  it("remembers an instrument that was taken off, and forgets a thing that was added", () => {
    expect(without("Guitar")(gear).off).toEqual(["Cajon", "Guitar"])
    const added = withThing("Micro")(gear)
    expect(added.things.at(-1)).toMatchObject({ name: "Micro", isOpen: true })
    expect(without("Micro")(added)).toEqual(gear)
  })

  it("does not add twice what differs only in capitals and spaces", () => {
    expect(isOnList(gear, " bass ")).toBe(true)
    expect(withThing("BASS")(gear)).toBe(gear)
    expect(withThing("cajon")(gear).off).toEqual([])
  })
})

describe("asBefore", () => {
  it("puts back only the things it is about", () => {
    const later = withNote("Bass", "mới")(without("Guitar")(gear))
    const back = asBefore(gear, ["Guitar"])(later)
    expect(back.off).toEqual(["Cajon"])
    expect(back.things.map((t) => [t.name, t.note])).toEqual([
      ["Bass", "mới"],
      ["Guitar", ""],
    ])
    expect(back.things[1]).toEqual(guitar(gear))
  })

  it("takes away what was added", () => {
    expect(asBefore(gear, ["Cajon"])(withThing("Cajon")(gear))).toEqual(gear)
  })
})
