import {
  asBefore,
  seenOf,
  withAnswer,
  withAtVenue,
  withNote,
  without,
  withPeople,
  withThing,
  withTick,
  withTime,
  type Me,
  type ShownShow,
} from "@/app/api/gear-changes"
import {
  gearApi,
  saveGear,
  type GearChange,
  type GearWrite,
} from "@/app/api/endpoints/gear"
import { useAppDispatch, useAppStore } from "@/app/hooks"
import type { GearAnswer, GearThingDto, GearTimeInput } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** One change by an admin. */
interface Change {
  write: GearWrite
  /** What it does to the list on the screen. */
  show: GearChange
  /** The things it is about. */
  names?: string[]
  /** What Undo does to the list on the screen. Missing: these things are as they were. */
  back?: GearChange
  /** The message with Undo. Missing: another tap takes it back. */
  said?: string
}

/**
 * What an admin does with the list of a show. Every change shows at once, is saved after those before it, and can be
 * undone from its message, with the answers of others. A refusal takes only this change back and says why. The two that a
 * form asks for fail loudly instead, so that what was typed stays there.
 */
export function useGear(space: ShownShow, me: Me) {
  const { id: sid, eventAt } = space
  const { gear: words, common } = useTexts("show")
  const dispatch = useAppDispatch()
  const store = useAppStore()

  const undo = async (write: GearWrite, show: GearChange) => {
    try {
      await dispatch(saveGear(sid, write, show))
    } catch (error) {
      notify.failed(error, words.failed.undo, {
        retry: () => void undo(write, show),
      })
    }
  }
  const save = async ({ write, show, names = [], back, said }: Change) => {
    const before = gearApi.endpoints.getGear.select(sid)(store.getState()).data
    const { undoId, gear } = await dispatch(saveGear(sid, write, show))
    if (undoId && said && before)
      notify.undo(
        said,
        () =>
          void undo(
            { method: "POST", path: "/undo", body: { undoId } },
            back ?? asBefore(before, names)
          )
      )
    return gear
  }
  /** For a tap: it says itself when it fails. */
  const tap = async (change: Change, failed: string) => {
    try {
      await save(change)
    } catch (error) {
      notify.failed(error, failed, { retry: () => void tap(change, failed) })
    }
  }

  const choose = (
    choices: { thing: GearThingDto; memberIds: string[] }[],
    said: string,
    failed: string
  ) => {
    const people = choices.map(({ thing, memberIds }) => ({
      thing: thing.name,
      memberIds,
    }))
    void tap(
      {
        write: {
          method: "PUT",
          path: "/people",
          body: {
            choices: choices.map(({ thing }, i) => ({
              ...people[i],
              seen: seenOf(thing, space),
            })),
          },
        },
        show: withPeople(people, me),
        names: people.map(({ thing }) => thing),
        said,
      },
      failed
    )
  }
  const change = (
    thing: GearThingDto,
    body:
      | { note: string }
      | { atVenue: boolean }
      | { isHere: boolean }
      | { isOff: true },
    show: GearChange,
    said?: string
  ): Change => ({
    write: {
      method: "PATCH",
      path: "/thing",
      body: { thing: thing.name, seen: seenOf(thing, space), ...body },
    },
    show,
    names: [thing.name],
    said,
  })

  return {
    /** Who brings one thing from now on. `name`: of the only one who is new. */
    choose: (thing: GearThingDto, memberIds: string[], name?: string) =>
      choose(
        [{ thing, memberIds }],
        name
          ? words.done.chosen({ name, thing: thing.name })
          : words.done.changed({ thing: thing.name }),
        words.failed.people({ thing: thing.name })
      ),
    chooseAll: (choices: { thing: GearThingDto; memberIds: string[] }[]) =>
      choose(
        choices,
        words.done.chosenAll(choices.length),
        words.failed.peopleOfAll
      ),
    setAtVenue: (thing: GearThingDto, atVenue: boolean) =>
      void tap(
        change(
          thing,
          { atVenue },
          withAtVenue(thing.name, atVenue),
          words.done[atVenue ? "atVenue" : "notAtVenue"]({ thing: thing.name })
        ),
        common.notSaved
      ),
    tick: (thing: GearThingDto, isHere: boolean) =>
      void tap(
        change(thing, { isHere }, withTick(thing.name, isHere)),
        common.notSaved
      ),
    remove: (thing: GearThingDto) =>
      void tap(
        change(
          thing,
          { isOff: true },
          without(thing.name),
          words.done.removed({ thing: thing.name })
        ),
        common.notSaved
      ),
    /** What somebody said by voice. */
    writeDown: (
      thing: GearThingDto,
      { memberId, name }: Me,
      answer: GearAnswer
    ) =>
      void tap(
        {
          write: {
            method: "PUT",
            path: `/answers/${memberId}`,
            body: { thing: thing.name, answer, eventAt },
          },
          show: withAnswer(
            thing.name,
            memberId,
            answer,
            memberId === me.memberId ? null : me
          ),
          names: [thing.name],
          said: words.done.answer({ name }),
        },
        common.notSaved
      ),
    /** Refuses with the error. */
    setNote: (thing: GearThingDto, note: string) =>
      save(
        change(
          thing,
          { note },
          withNote(thing.name, note),
          words.done.note({ thing: thing.name })
        )
      ),
    /** Answers with the list. Refuses with the error. */
    add: (name: string) =>
      save({
        write: { method: "POST", path: "", body: { name } },
        show: withThing(name),
        names: [name],
      }),
    /** Refuses with the error. `seen`: what the page showed when the reader began to choose. */
    setTime: (bringBy: string | null, seen: GearTimeInput["seen"]) =>
      save({
        write: { method: "PATCH", path: "", body: { bringBy, seen } },
        show: withTime(bringBy),
        back: withTime(seen.bringBy),
        said: words.done.time[
          !seen.bringBy ? "added" : bringBy ? "changed" : "removed"
        ],
      }),
  }
}

export type GearActions = ReturnType<typeof useGear>
