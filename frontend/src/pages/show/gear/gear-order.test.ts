import { renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { GearThingDto } from "@/contracts/api"
import {
  orderOf,
  useGearOrder,
  useSteadyNames,
} from "@/pages/show/gear/gear-order"
import { aGear, aThing, anAmp, bringer } from "@/pages/show/gear/gear.fixture"

const guitar = aThing("Guitar", { bringers: [bringer("an", "yes")] })
const bass = aThing("Bass")
const keys = aThing("Keyboard", { bringers: [bringer("me", "yes")] })
const drums = aThing("Drums", { atVenue: true })
const amp = anAmp()
const all = [guitar, bass, keys, drums, amp]
const admin = { meId: "me", canManage: true, phase: "planning" as const }

describe("orderOf", () => {
  it("has the reader's own first, then what nobody brings, for members too and also on the day", () => {
    const order = {
      own: ["Keyboard"],
      others: ["Bass", "Ampli bass", "Guitar", "Drums"],
    }
    const member = { ...admin, canManage: false }
    expect(orderOf(all, admin)).toEqual(order)
    expect(orderOf(all, member)).toEqual(order)
    expect(orderOf(all, { ...member, phase: "day" })).toEqual(order)
  })

  it("does not count as the reader's own what they can't bring", () => {
    const refused = aThing("Cajon", { bringers: [bringer("me", "no")] })
    expect(orderOf([guitar, refused, keys], admin)).toEqual({
      own: ["Keyboard"],
      others: ["Cajon", "Guitar"],
    })
  })

  it("is one list once the show is over", () => {
    expect(orderOf(all, { ...admin, phase: "over" })).toEqual({
      own: [],
      others: ["Guitar", "Bass", "Keyboard", "Drums", "Ampli bass"],
    })
  })

  it("groups by person on the day, after what nobody brings and before what is at the venue", () => {
    const cajon = aThing("Cajon", { bringers: [bringer("an")] })
    const cable = anAmp({ name: "Dây jack", bringers: [bringer("an", "no")] })
    expect(
      orderOf([drums, guitar, keys, cajon, cable, bass], {
        ...admin,
        phase: "day",
      })
    ).toEqual({
      own: [],
      others: ["Dây jack", "Bass", "Guitar", "Cajon", "Keyboard", "Drums"],
    })
  })
})

describe("useGearOrder", () => {
  const open = (things: GearThingDto[]) => {
    const { result, rerender } = renderHook(
      ({ things, onDay }) =>
        useGearOrder(aGear(things), {
          ...admin,
          phase: onDay ? "day" : "planning",
        }),
      { initialProps: { things, onDay: false } }
    )
    return {
      names: () => ({
        own: result.current.own.map((t) => t.name),
        others: result.current.others.map((t) => t.name),
      }),
      becomes: (things: GearThingDto[], onDay = false) =>
        rerender({ things, onDay }),
    }
  }

  it("moves nothing when somebody is chosen or takes a thing themselves", () => {
    const page = open([guitar, bass, amp])
    const before = { own: [], others: ["Bass", "Ampli bass", "Guitar"] }
    expect(page.names()).toEqual(before)
    page.becomes([
      guitar,
      { ...bass, isOpen: false, bringers: [bringer("me", "yes")] },
      amp,
    ])
    expect(page.names()).toEqual(before)
  })

  it("puts new things at the end, and gives one that comes back its place", () => {
    const page = open([guitar, bass, amp])
    page.becomes([guitar, amp])
    expect(page.names().others).toEqual(["Ampli bass", "Guitar"])
    page.becomes([aThing("Cajon"), guitar, bass, amp])
    expect(page.names().others).toEqual([
      "Bass",
      "Ampli bass",
      "Guitar",
      "Cajon",
    ])
  })

  it("sorts anew when the day begins", () => {
    const page = open([drums, keys, bass])
    page.becomes([drums, keys, bass], true)
    expect(page.names()).toEqual({
      own: [],
      others: ["Bass", "Keyboard", "Drums"],
    })
  })
})

it("keeps the offered names in their places while they are the same people", () => {
  const { result, rerender } = renderHook(useSteadyNames, {
    initialProps: ["an", "binh"],
  })
  rerender(["binh", "an"])
  expect(result.current).toEqual(["an", "binh"])
  rerender(["binh"])
  expect(result.current).toEqual(["binh"])
})
