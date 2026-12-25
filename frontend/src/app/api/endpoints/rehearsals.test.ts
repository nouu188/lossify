import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { homeApi } from "@/app/api/endpoints/home"
import { rehearsalsApi } from "@/app/api/endpoints/rehearsals"
import { store } from "@/app/store"
import type { HomeDto, RehearsalDto } from "@/contracts/api"
import { json, stubApi } from "@/test/api"

const DAY = 24 * 60 * 60 * 1000
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString()
const rehearsal = (reply: string | null) =>
  ({
    id: "r1",
    spaceId: "s1",
    startsAt: at(2),
    endsAt: at(2.1),
    location: "Room 5",
    calledMemberIds: ["me", "you"],
    replies: reply ? [{ memberId: "me", reply, note: "", setBy: null }] : [],
    again: null,
    canSuggestTime: reply === "no",
  }) as unknown as RehearsalDto

/** What the server has, and how its next answer to a tap goes. */
let saved: string | null
let held: (() => void)[]
let refuses: boolean
/** Lists that are read, but not answered yet. */
let slowLists: (() => void)[] | null

beforeEach(() => {
  saved = null
  held = []
  refuses = false
  slowLists = null
  store.dispatch(api.util.resetApiState())
  stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    if (request.method === "GET") {
      const known = saved
      if (slowLists) await new Promise<void>((go) => slowLists!.push(go))
      return json(
        pathname.endsWith("/home")
          ? {
              shows: [
                {
                  space: { id: "s1" },
                  polls: [],
                  nextRehearsals: [rehearsal(known)],
                },
              ],
            }
          : [rehearsal(known)]
      )
    }
    const { reply } = (await request.json()) as { reply: string }
    await new Promise<void>((go) => held.push(go))
    if (refuses) return json({ code: "rehearsal-moved" }, 409)
    saved = reply
    return json(rehearsal(reply))
  })
  store.dispatch(rehearsalsApi.endpoints.listRehearsals.initiate("s1"))
  store.dispatch(homeApi.endpoints.getHome.initiate("w1"))
})
afterEach(() => vi.unstubAllGlobals())

const inList = () =>
  rehearsalsApi.endpoints.listRehearsals.select("s1")(store.getState())
    .data?.[0]
const onHome = () =>
  homeApi.endpoints.getHome.select("w1")(store.getState()).data as
    HomeDto | undefined
const shown = () => [
  inList()?.replies[0]?.reply,
  onHome()?.shows[0].nextRehearsals[0].replies[0]?.reply,
]
const answer = (reply: "yes" | "no") =>
  store.dispatch(
    rehearsalsApi.endpoints.replyRehearsal.initiate({
      rehearsal: rehearsal(null),
      memberId: "me",
      reply,
      note: "",
    })
  )
const isLoaded = () =>
  vi.waitFor(() => expect(inList() && onHome()).toBeDefined())

it("shows an own answer at once, on Home too, and no older list takes it back", async () => {
  await isLoaded()
  const sent = answer("no")
  expect(shown()).toEqual(["no", "no"])
  // The button for another time comes with the answer, not after it.
  expect(inList()?.canSuggestTime).toBe(true)

  // Read before the server had the answer.
  await store.dispatch(
    rehearsalsApi.endpoints.listRehearsals.initiate("s1", {
      forceRefetch: true,
    })
  )
  expect(shown()).toEqual(["no", "no"])
  await vi.waitFor(() => expect(held).toHaveLength(1))
  held[0]()
  await sent
  expect(shown()).toEqual(["no", "no"])
})

it("is not taken back by a list from before that arrives long after it", async () => {
  await isLoaded()
  slowLists = []
  const lists = [
    store.dispatch(
      rehearsalsApi.endpoints.listRehearsals.initiate("s1", {
        forceRefetch: true,
      })
    ),
    store.dispatch(
      homeApi.endpoints.getHome.initiate("w1", { forceRefetch: true })
    ),
  ]
  await vi.waitFor(() => expect(slowLists).toHaveLength(2))
  const old = slowLists
  const sent = answer("no")
  await vi.waitFor(() => expect(held).toHaveLength(1))
  held[0]()
  await sent

  // Everything from here on: is there a moment with the old answer?
  const seen = new Set<string | undefined>()
  const stop = store.subscribe(() => shown().forEach((r) => seen.add(r)))
  slowLists = null
  old.forEach((go) => go())
  await Promise.all(lists)
  await vi.waitFor(() => expect(seen.size).toBeGreaterThan(0))
  stop()
  expect([...seen]).toEqual(["no"])

  // Whoever writes down another answer later is heard.
  saved = "late"
  await vi.waitFor(async () => {
    await store.dispatch(
      rehearsalsApi.endpoints.listRehearsals.initiate("s1", {
        forceRefetch: true,
      })
    )
    expect(shown()[0]).toBe("late")
  })
})

it("does not go back to the first of two quick answers", async () => {
  await isLoaded()
  const seen = new Set<string | undefined>()
  const first = answer("no")
  const second = answer("yes")
  const stop = store.subscribe(() => shown().forEach((r) => seen.add(r)))
  await vi.waitFor(() => expect(held).toHaveLength(1))
  held[0]()
  await first
  await vi.waitFor(() => expect(held).toHaveLength(2))
  held[1]()
  await second
  stop()
  expect(shown()).toEqual(["yes", "yes"])
  expect([...seen]).toEqual(["yes"])
})

it("takes it back when the server refuses it", async () => {
  await isLoaded()
  refuses = true
  const sent = answer("yes")
  expect(shown()).toEqual(["yes", "yes"])
  await vi.waitFor(() => expect(held).toHaveLength(1))
  held[0]()
  await sent
  await vi.waitFor(() => expect(shown()).toEqual([undefined, undefined]))
})
