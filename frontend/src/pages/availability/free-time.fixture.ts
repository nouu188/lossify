import { act } from "@testing-library/react"

import { api } from "@/app/api/base-api"
import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import type {
  ChangeFreeTimeInput,
  FreeTimeDto,
  FreeTimeHelpDto,
  ListedMemberDto,
  MeDto,
  SlotDto,
  TimeRangeDto,
} from "@/contracts/api"
import {
  applyChange,
  type FreeTimeChange,
  type Interval,
  zonedToInstant,
} from "@/contracts/logic"
import { toInterval } from "@/pages/availability/free-hours"
import { json, stubApi } from "@/test/api"

const TZ = "Asia/Ho_Chi_Minh"

/** `ymd` in the club's time: "2026-12-26", "18:00", "21:00" */
export const aTime = (ymd: string, from: string, to: string): TimeRangeDto => ({
  startsAt: zonedToInstant(ymd, from, TZ).toISOString(),
  endsAt: zonedToInstant(ymd, to, TZ).toISOString(),
})

export const toRange = ({ start, end }: Interval): TimeRangeDto => ({
  startsAt: new Date(start).toISOString(),
  endsAt: new Date(end).toISOString(),
})

export const aHelp = (
  names: string[],
  { added = [], removed = [] }: Partial<FreeTimeHelpDto> = {}
): FreeTimeHelpDto => ({
  by: names.map((name) => ({ memberId: name.toLowerCase(), name })),
  at: "2026-12-23T01:00:00.000Z",
  added,
  removed,
})

/** The free time of a club, for the reader "me". What they do to somebody else's counts as help. */
export function openFreeTime(times: Record<string, TimeRangeDto[]> = {}) {
  let ids = 0
  const saved = (list: TimeRangeDto[]): SlotDto[] =>
    list.map((time) => ({ id: `slot-${++ids}`, ...time }))
  const club = {
    people: new Map<string, FreeTimeDto>(
      Object.entries(times).map(([memberId, list]) => [
        memberId,
        { slots: saved(list), help: null },
      ])
    ),
    /** Everybody in the club, for whoever may see that list. */
    members: [] as Partial<ListedMemberDto>[],
    /** What Undo brings back after "Put it back". */
    putBack: null as FreeTimeDto | null,
    /** What a change is answered with instead. null: this one is saved. */
    refusal: null as ((request: Request) => Response | null) | null,
    of(memberId: string) {
      const person = club.people.get(memberId) ?? { slots: [], help: null }
      club.people.set(memberId, person)
      return person
    },
    hours: (memberId: string) =>
      club
        .of(memberId)
        .slots.map(({ startsAt, endsAt }) => ({ startsAt, endsAt })),
    /** Somebody else has changed something: the page asks again. */
    refresh: () =>
      act(async () => {
        store.dispatch(api.util.invalidateTags(["MyAvailability"]))
        await Promise.resolve()
      }),
    signIn: () =>
      act(async () => {
        store.dispatch(api.util.resetApiState())
        await store.dispatch(
          authApi.util.upsertQueryData("getMe", undefined, {
            user: { id: "u" },
            memberships: [
              {
                workspaceId: "w",
                memberId: "me",
                timezone: TZ,
                seesMembers: true,
              },
            ],
          } as unknown as MeDto)
        )
      }),
    requests: [] as Request[],
  }
  club.requests = stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    const [, memberId, action] =
      /members\/([^/]+)\/availability(?:\/(.+))?$/.exec(pathname) ?? []
    if (pathname.endsWith("/members")) return json(club.members)
    if (request.method === "GET") return json(club.of(memberId))
    const refused = club.refusal?.(request)
    if (refused) return refused
    if (pathname.endsWith("/agree")) {
      club.of("me").help = null
      return new Response(null, { status: 204 })
    }
    const person = club.of(memberId)
    const noContent = () => new Response(null, { status: 204 })
    /** As the server does it: hours, not blocks. */
    const write = (change: ChangeFreeTimeInput) => {
      const inMs: FreeTimeChange = {
        add: change.add.map(toInterval),
        remove: change.remove.map(toInterval),
      }
      person.slots = saved(
        applyChange(person.slots.map(toInterval), inMs).map(toRange)
      )
    }
    if (action === "put-back") {
      club.putBack = { ...person }
      const { added = [], removed = [] } = person.help ?? {}
      write({ add: removed, remove: added })
      person.help = null
      return json({ undoId: "undo" })
    }
    if (action === "restore") {
      Object.assign(person, club.putBack)
      return noContent()
    }
    const change = (await request.json()) as ChangeFreeTimeInput
    write(change)
    if (memberId !== "me")
      person.help = aHelp(["Tam Lê"], {
        added: [...(person.help?.added ?? []), ...change.add],
        removed: [...(person.help?.removed ?? []), ...change.remove],
      })
    return noContent()
  })
  return club
}
