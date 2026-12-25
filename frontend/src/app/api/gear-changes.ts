import type { GearChange } from "@/app/api/endpoints/gear"
import type {
  GearAnswer,
  GearDto,
  GearThingDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { gearIsOpen, gearKey } from "@/contracts/logic"

/** What a change does to the list on the screen until the server answers with its own. Each can be done twice. */

export interface Me {
  memberId: string
  name: string
}

/** What a word or a decision was about: the show with the day and the place that were on the screen. */
export type ShownShow = Pick<SpaceSummaryDto, "id" | "eventAt" | "venue">

/** What the caller saw, for the server to compare. */
export const seenOf = (
  { bringers, atVenue }: GearThingDto,
  { eventAt, venue }: ShownShow
) => ({
  memberIds: bringers.map((b) => b.memberId),
  atVenue,
  venue,
  eventAt,
})

const onThing =
  (name: string, change: (thing: GearThingDto) => GearThingDto): GearChange =>
  (gear) => ({
    ...gear,
    things: gear.things.map((thing) => {
      if (thing.name !== name) return thing
      const changed = change(thing)
      return { ...changed, isOpen: gearIsOpen(changed) }
    }),
  })

/** Whoever stays keeps their answer. An admin who chooses themselves for one thing has said yes. */
export const withPeople =
  (choices: { thing: string; memberIds: string[] }[], me: Me): GearChange =>
  (gear) =>
    choices.reduce(
      (list, { thing: name, memberIds }) =>
        onThing(name, (thing) => ({
          ...thing,
          atVenue: thing.atVenue && memberIds.length === 0,
          bringers: memberIds.map(
            (memberId) =>
              thing.bringers.find((b) => b.memberId === memberId) ?? {
                memberId,
                answer:
                  memberId === me.memberId && choices.length === 1
                    ? "yes"
                    : null,
                setBy: null,
              }
          ),
        }))(list),
      gear
    )

export const withAtVenue = (name: string, atVenue: boolean) =>
  onThing(name, (thing) => ({
    ...thing,
    atVenue,
    bringers: atVenue ? [] : thing.bringers,
  }))

export const withNote = (name: string, note: string) =>
  onThing(name, (thing) => ({ ...thing, note }))

export const withTick = (name: string, isHere: boolean) =>
  onThing(name, (thing) => ({ ...thing, isHere }))

/** The answer of somebody who is down for it. `writer`: who writes it down for them. */
export const withAnswer = (
  name: string,
  memberId: string,
  answer: GearAnswer,
  writer: Me | null
) =>
  onThing(name, (thing) => ({
    ...thing,
    bringers: thing.bringers.map((b) =>
      b.memberId === memberId ? { memberId, answer, setBy: writer } : b
    ),
  }))

/** The reader takes something that is open. Whoever can't bring it is no longer down for it. */
export const withTaken = (name: string, memberId: string) =>
  onThing(name, (thing) => ({
    ...thing,
    bringers: [
      ...thing.bringers.filter(
        (b) => b.answer !== "no" && b.memberId !== memberId
      ),
      { memberId, answer: "yes" as const, setBy: null },
    ],
  }))

export const withTime =
  (bringBy: string | null): GearChange =>
  (gear) => ({ ...gear, bringBy })

export const without =
  (name: string): GearChange =>
  (gear) => {
    const thing = gear.things.find((t) => t.name === name)
    return {
      ...gear,
      things: gear.things.filter((t) => t !== thing),
      off:
        thing?.setlist && !gear.off.includes(name)
          ? [...gear.off, name]
          : gear.off,
    }
  }

export const withThing =
  (name: string): GearChange =>
  (gear) =>
    isOnList(gear, name)
      ? gear
      : {
          ...gear,
          things: [
            ...gear.things,
            {
              name,
              setlist: null,
              isAdded: true,
              note: "",
              atVenue: false,
              wasAt: null,
              isOpen: true,
              isHere: false,
              bringers: [],
            },
          ],
          off: gear.off.filter((other) => gearKey(other) !== gearKey(name)),
        }

export const isOnList = ({ things }: GearDto, name: string): boolean =>
  things.some((thing) => gearKey(thing.name) === gearKey(name))

/** Puts these things back to what they were in `before`. */
export const asBefore =
  (before: GearDto, names: string[]): GearChange =>
  (gear) => {
    const was = before.things.filter((thing) => names.includes(thing.name))
    const isStill = (name: string) => gear.things.some((t) => t.name === name)
    return {
      ...gear,
      things: [
        ...gear.things.flatMap((thing) =>
          names.includes(thing.name)
            ? was.filter((t) => t.name === thing.name)
            : [thing]
        ),
        ...was.filter((thing) => !isStill(thing.name)),
      ],
      off: [
        ...gear.off.filter((name) => !names.includes(name)),
        ...before.off.filter((name) => names.includes(name)),
      ],
    }
  }
