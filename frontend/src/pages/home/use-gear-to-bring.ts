import { useState } from "react"

import type { GearAnswer, HomeShowDto, HomeThingDto } from "@/contracts/api"
import { showPhase } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"

/** The day before everything has to be there it is time to pack. */
const PACKING_DAYS = 1

export interface ShowGear {
  show: HomeShowDto
  things: HomeThingDto[]
  /** Until everything has to be there. */
  daysLeft: number
}

/**
 * What the reader brings to their shows that are not over, each thing in one place of Home: what to pack now, what they
 * still have to answer, and what they have promised for later. An answer stays where it was given for this visit, so that
 * it can be changed there.
 */
export function useGearToBring(shows: HomeShowDto[]) {
  const now = useNow()
  const format = useFormat()
  /** What was answered in this visit. It counts from the tap until the server has it: `over` is the thing from before. */
  const [given, setGiven] = useState<
    Record<string, { answer: GearAnswer; over: HomeThingDto } | null>
  >({})
  const keyOf = ({ space }: HomeShowDto, { name }: HomeThingDto) =>
    `${space.id} ${name}`

  const soon: ShowGear[] = []
  const asked: ShowGear[] = []
  const later: ShowGear[] = []
  for (const show of shows) {
    const { space, gear } = show
    if (showPhase(Date.parse(space.eventAt), now, format.timeZone) === "past")
      continue
    const daysLeft = format.daysUntil(gear.bringBy ?? space.eventAt, now)
    const isPacking = daysLeft <= PACKING_DAYS
    const isAsked = (thing: HomeThingDto) =>
      thing.answer === null ||
      keyOf(show, thing) in given ||
      // An admin wrote it down: not their own word yet. When it is time to pack, that is what counts.
      (thing.setBy !== null && !(isPacking && thing.answer === "yes"))
    const promised = gear.things.filter(
      (thing) => thing.answer === "yes" && !isAsked(thing)
    )
    const put = (list: ShowGear[], things: HomeThingDto[]) =>
      things.length > 0 && list.push({ show, things, daysLeft })
    put(isPacking ? soon : later, promised)
    put(asked, gear.things.filter(isAsked))
  }

  return {
    soon,
    asked,
    later,
    /** The reader's answer as it is on the screen. */
    answerOf(show: HomeShowDto, thing: HomeThingDto) {
      const mine = given[keyOf(show, thing)]
      return mine?.over === thing
        ? { answer: mine.answer, setBy: null }
        : thing.answer && { answer: thing.answer, setBy: thing.setBy }
    },
    /** null: it was not saved after all. */
    remember: (
      show: HomeShowDto,
      thing: HomeThingDto,
      answer: GearAnswer | null
    ) =>
      setGiven((before) => ({
        ...before,
        [keyOf(show, thing)]: answer && { answer, over: thing },
      })),
  }
}

export type GearToBring = ReturnType<typeof useGearToBring>
