import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { gearApi, saveGear } from "@/app/api/endpoints/gear"
import { songsApi } from "@/app/api/endpoints/songs"
import { withNote, withTick } from "@/app/api/gear-changes"
import { store } from "@/app/store"
import type { GearDto, UpdateSongInput } from "@/contracts/api"
import { aGear, aThing } from "@/pages/show/gear/gear.fixture"
import { json, stubApi } from "@/test/api"

interface Call {
  path: string
  answer: (body: unknown, status?: number) => void
}
let waiting: Call[]
/** Each request waits until the test answers it. */
const answer = async (path: string, body: unknown, status?: number) => {
  await vi.waitFor(() => expect(waiting.map((c) => c.path)).toContain(path))
  const [call] = waiting.splice(
    waiting.findIndex((c) => c.path === path),
    1
  )
  call.answer(body, status)
}

beforeEach(() => {
  store.dispatch(api.util.resetApiState())
  waiting = []
  stubApi(
    (request) =>
      new Promise<Response>((resolve) =>
        waiting.push({
          path: `${request.method} ${new URL(request.url).pathname}`,
          answer: (body, status) => resolve(json(body, status)),
        })
      )
  )
})
afterEach(() => vi.unstubAllGlobals())

const GET = "GET /api/spaces/s/gear"
const PATCH = "PATCH /api/spaces/s/gear/thing"
const ticked = (...here: string[]) =>
  aGear(["Bass", "Cajon"].map((n) => aThing(n, { isHere: here.includes(n) })))
const shown = () =>
  gearApi.endpoints.getGear
    .select("s")(store.getState())
    .data?.things.filter((t) => t.isHere)
    .map((t) => t.name)
const open = async (gear: GearDto) => {
  store.dispatch(gearApi.endpoints.getGear.initiate("s"))
  await answer(GET, gear)
  await vi.waitFor(() => expect(shown()).toBeDefined())
}
const SHOW = "2027-01-14T12:30:00.000Z"
const tick = (thing: string, isHere = true) =>
  store.dispatch(
    saveGear(
      "s",
      {
        method: "PATCH",
        path: "/thing",
        body: {
          thing,
          seen: { memberIds: [], atVenue: false, venue: "", eventAt: SHOW },
          isHere,
        },
      },
      withTick(thing, isHere)
    )
  )

it("shows every tap at once, sends one after the other, and a slow answer takes none back", async () => {
  await open(ticked())
  const first = tick("Bass")
  const second = tick("Cajon")
  expect(shown()).toEqual(["Bass", "Cajon"])
  await vi.waitFor(() => expect(waiting).toHaveLength(1))
  // The server has only heard of the first one.
  await answer(PATCH, { gear: ticked("Bass"), undoId: null })
  await first
  expect(shown()).toEqual(["Bass", "Cajon"])
  await answer(PATCH, { gear: ticked("Bass", "Cajon"), undoId: null })
  await second
  expect(shown()).toEqual(["Bass", "Cajon"])
})

it("takes back only the change that was refused, and reads the list again", async () => {
  await open(ticked())
  const first = tick("Bass")
  const second = tick("Cajon")
  const refused = expect(first).rejects.toMatchObject({ status: 409 })
  await answer(PATCH, { code: "conflict/stale-version" }, 409)
  await refused
  expect(shown()).toEqual(["Cajon"])
  await answer(PATCH, { gear: ticked("Cajon"), undoId: null })
  await second
  await answer(GET, ticked("Cajon"))
  expect(shown()).toEqual(["Cajon"])
})

it("keeps a tap when a list arrives that was read before it", async () => {
  await open(ticked())
  store.dispatch(
    gearApi.endpoints.getGear.initiate("s", { forceRefetch: true })
  )
  const saved = tick("Bass")
  await answer(GET, ticked())
  await vi.waitFor(() => expect(waiting.map((c) => c.path)).toEqual([PATCH]))
  expect(shown()).toEqual(["Bass"])
  await answer(PATCH, { gear: ticked("Bass"), undoId: null })
  await saved
  expect(shown()).toEqual(["Bass"])
})

it("saves from a page that has not read the list", async () => {
  const saved = store.dispatch(
    saveGear(
      "s",
      {
        method: "PUT",
        path: "/me",
        body: { thing: "Bass", answer: "yes", eventAt: SHOW },
      },
      withNote("Bass", "")
    )
  )
  await answer("PUT /api/spaces/s/gear/me", { gear: ticked(), undoId: null })
  await expect(saved).resolves.toMatchObject({ undoId: null })
})

it("reads the list again when a part of a song changes in this tab", async () => {
  await open(ticked())
  store.dispatch(
    songsApi.endpoints.updateSong.initiate({
      sid: "s",
      songId: "a",
      body: { version: 1, parts: [] } as unknown as UpdateSongInput,
    })
  )
  await answer("PUT /api/spaces/s/songs/a", { id: "a", parts: [] })
  await vi.waitFor(() => expect(waiting.map((c) => c.path)).toContain(GET))
})
