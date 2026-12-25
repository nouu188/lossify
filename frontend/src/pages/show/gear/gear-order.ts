import { useState } from "react"

import type { GearDto, GearThingDto } from "@/contracts/api"

/** The names of the things, in the order the page shows them. */
export interface GearOrder {
  /** What the reader brings, under a heading of its own. Empty: one list. */
  own: string[]
  others: string[]
}

/**
 * What the reader brings or is asked for, then what nobody brings, because that is what a message in the chat sends people
 * here for, then the order of the server: the club's instruments, then by age. On the day, for admins: what nobody brings,
 * then everybody's things side by side, so that one person is asked once, then what is at the venue. Afterwards one list in
 * the order of the server.
 */
export function orderOf(
  things: GearThingDto[],
  {
    meId,
    canManage,
    phase,
  }: { meId: string; canManage: boolean; phase: "planning" | "day" | "over" }
): GearOrder {
  const names = (list: GearThingDto[]) => list.map((thing) => thing.name)
  if (phase === "over") return { own: [], others: names(things) }
  if (canManage && phase === "day") {
    const people = things.flatMap((t) => t.bringers.map((b) => b.memberId))
    const group = ({ atVenue, bringers }: GearThingDto) => {
      const first = bringers.find((b) => b.answer !== "no")
      return atVenue ? Infinity : first ? people.indexOf(first.memberId) : -1
    }
    return {
      own: [],
      others: names(things.toSorted((a, b) => sortable(group(a), group(b)))),
    }
  }
  const isOwn = ({ bringers }: GearThingDto) =>
    bringers.some((b) => b.memberId === meId && b.answer !== "no")
  return {
    own: names(things.filter(isOwn)),
    others: names(
      things
        .filter((thing) => !isOwn(thing))
        .toSorted((a, b) => Number(b.isOpen) - Number(a.isOpen))
    ),
  }
}

/** Two at the venue are equal, and Infinity - Infinity is not. */
const sortable = (a: number, b: number) => (a === b ? 0 : a - b)

/** The order from before for a list that has changed: new things go to the end, and one that comes back has its old place. */
export function keepOrder(
  { own, others }: GearOrder,
  things: GearThingDto[]
): GearOrder {
  const known = new Set([...own, ...others])
  const added = things.map(({ name }) => name).filter((n) => !known.has(n))
  return added.length > 0
    ? { own, others: [...others, ...added] }
    : { own, others }
}

/**
 * Sorted when the view opens, and again when the day begins. In between nothing moves under the finger: a row that has
 * got somebody stays where it is.
 */
export function useGearOrder(
  { things }: GearDto,
  view: Parameters<typeof orderOf>[1]
): { own: GearThingDto[]; others: GearThingDto[] } {
  const key = `${view.meId} ${view.canManage} ${view.phase}`
  const [steady, setSteady] = useState(() => ({
    key,
    order: orderOf(things, view),
  }))
  const order =
    steady.key === key ? keepOrder(steady.order, things) : orderOf(things, view)
  const size = (o: GearOrder) => o.own.length + o.others.length
  if (steady.key !== key || size(order) !== size(steady.order))
    setSteady({ key, order })
  const byName = new Map(things.map((thing) => [thing.name, thing]))
  const pick = (names: string[]) => names.flatMap((n) => byName.get(n) ?? [])
  return { own: pick(order.own), others: pick(order.others) }
}

/** The people offered in a row stay in their places as long as they are the same ones. */
export function useSteadyNames(ranked: string[]): string[] {
  const key = ranked.toSorted().join()
  const [steady, setSteady] = useState({ key, ranked })
  if (steady.key !== key) setSteady({ key, ranked })
  return steady.key === key ? steady.ranked : ranked
}
