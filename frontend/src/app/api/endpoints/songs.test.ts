import { afterEach, describe, expect, it, vi } from "vitest"

import { songsApi } from "@/app/api/endpoints/songs"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"
import { json, stubApi } from "@/test/api"

afterEach(() => vi.unstubAllGlobals())

/** Answers in the order the test decides: each call waits until `answer` is called for it. */
function heldApi() {
  const waiting: { path: string; answer: (body: unknown) => void }[] = []
  stubApi(
    (request) =>
      new Promise<Response>((resolve) =>
        waiting.push({
          path: `${request.method} ${new URL(request.url).pathname}`,
          answer: (body) => resolve(json(body)),
        })
      )
  )
  return async (path: string, body: unknown) => {
    await vi.waitFor(() =>
      expect(waiting.map((call) => call.path)).toContain(path)
    )
    waiting
      .splice(
        waiting.findIndex((call) => call.path === path),
        1
      )[0]
      .answer(body)
  }
}

describe("a list that was read before a change and arrives after it", () => {
  it("does not take back a readiness", async () => {
    const answer = heldApi()
    const song = (readiness: string | null) => ({
      id: "s1",
      takes: [{ memberId: "me", liked: false, readiness, tone: null }],
    })
    const readiness = () =>
      songsApi.endpoints.listSongs.select("a")(store.getState()).data?.[0]
        .takes[0].readiness

    store.dispatch(songsApi.endpoints.listSongs.initiate("a"))
    await answer("GET /api/spaces/a/songs", [song(null)])
    await vi.waitFor(() => expect(readiness()).toBeNull())

    store.dispatch(
      songsApi.endpoints.listSongs.initiate("a", { forceRefetch: true })
    )
    store.dispatch(
      songsApi.endpoints.updateMySong.initiate({
        sid: "a",
        songId: "s1",
        memberId: "me",
        body: { readiness: "ready" },
      })
    )
    expect(readiness()).toBe("ready")
    await answer("PATCH /api/spaces/a/songs/s1/me", song("ready"))
    await answer("GET /api/spaces/a/songs", [song(null)])
    await answer("GET /api/spaces/a/songs", [song("ready")])
    await vi.waitFor(() => expect(readiness()).toBe("ready"))
  })

  it("does not take back a move in the lineup", async () => {
    const answer = heldApi()
    const lineup = (...songIds: string[]) => [
      { id: "main", name: "Main", songIds },
    ]
    const order = () =>
      spacesApi.endpoints.getSpace.select("a")(store.getState()).data?.lineup[0]
        .songIds

    store.dispatch(spacesApi.endpoints.getSpace.initiate("a"))
    await answer("GET /api/spaces/a", { id: "a", lineup: lineup("s1", "s2") })
    await vi.waitFor(() => expect(order()).toEqual(["s1", "s2"]))

    store.dispatch(
      spacesApi.endpoints.getSpace.initiate("a", { forceRefetch: true })
    )
    store.dispatch(
      songsApi.endpoints.moveSong.initiate({
        sid: "a",
        songId: "s2",
        sectionId: "main",
        index: 0,
      })
    )
    expect(order()).toEqual(["s2", "s1"])
    await answer("POST /api/spaces/a/lineup/move", {
      lineup: lineup("s2", "s1"),
    })
    await answer("GET /api/spaces/a", { id: "a", lineup: lineup("s1", "s2") })
    await answer("GET /api/spaces/a", { id: "a", lineup: lineup("s2", "s1") })
    await vi.waitFor(() => expect(order()).toEqual(["s2", "s1"]))
  })
})

describe("searchSongs", () => {
  it("tells the server to look only in the club, so the public catalogue is not asked", async () => {
    const requests = stubApi(() => json({ club: [], catalog: [] }))
    await store.dispatch(
      songsApi.endpoints.searchSongs.initiate({
        wid: "w",
        q: "nang tho",
        scope: "club",
      })
    )
    await store.dispatch(
      songsApi.endpoints.searchSongs.initiate({ wid: "w", q: "nang tho" })
    )
    expect(requests.map((request) => new URL(request.url).search)).toEqual([
      "?q=nang+tho&scope=club",
      "?q=nang+tho",
    ])
  })
})
