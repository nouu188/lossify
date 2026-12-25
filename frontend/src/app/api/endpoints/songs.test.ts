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
    await answer("GET /api/spaces/a", {
      id: "a",
      name: "Read before",
      lineup: lineup("s1", "s2"),
    })
    await vi.waitFor(() =>
      expect(
        spacesApi.endpoints.getSpace.select("a")(store.getState()).data?.name
      ).toBe("Read before")
    )
    expect(order()).toEqual(["s2", "s1"])
  })
})

describe("two quick changes", () => {
  it("keeps the last word about a song while the first is still being saved", async () => {
    const answer = heldApi()
    const song = (liked: boolean) => ({
      id: "s1",
      takes: [{ memberId: "me", liked, readiness: null, tone: null }],
    })
    const select = songsApi.endpoints.listSongs.select("b")
    const isLiked = () => select(store.getState()).data?.[0].takes[0].liked
    store.dispatch(songsApi.endpoints.listSongs.initiate("b"))
    await answer("GET /api/spaces/b/songs", [song(false)])
    await vi.waitFor(() => expect(isLiked()).toBe(false))

    const say = (liked: boolean) =>
      store.dispatch(
        songsApi.endpoints.updateMySong.initiate({
          sid: "b",
          songId: "s1",
          memberId: "me",
          body: { liked },
        })
      )
    void say(true)
    const last = say(false)
    const seen = [isLiked()]
    const stop = store.subscribe(() => void seen.push(isLiked()))
    await answer("PATCH /api/spaces/b/songs/s1/me", song(true))
    await answer("PATCH /api/spaces/b/songs/s1/me", song(false))
    await last
    stop()
    expect(new Set(seen)).toEqual(new Set([false]))
  })

  it("keeps the order that was made while the first move is still being saved", async () => {
    const answer = heldApi()
    const lineup = (...songIds: string[]) => [
      { id: "main", name: "Main", songIds },
    ]
    const select = spacesApi.endpoints.getSpace.select("b")
    const order = () =>
      select(store.getState()).data?.lineup[0].songIds.join(" ")
    store.dispatch(spacesApi.endpoints.getSpace.initiate("b"))
    await answer("GET /api/spaces/b", {
      id: "b",
      lineup: lineup("1", "2", "3"),
    })
    await vi.waitFor(() => expect(order()).toBe("1 2 3"))

    const move = (songId: string, index: number) =>
      store.dispatch(
        songsApi.endpoints.moveSong.initiate({
          sid: "b",
          songId,
          sectionId: "main",
          index,
        })
      )
    void move("3", 0)
    expect(order()).toBe("3 1 2")
    const last = move("2", 0)
    const seen = [order()]
    const stop = store.subscribe(() => void seen.push(order()))
    await answer("POST /api/spaces/b/lineup/move", {
      lineup: lineup("3", "1", "2"),
    })
    await answer("POST /api/spaces/b/lineup/move", {
      lineup: lineup("2", "3", "1"),
    })
    await last
    stop()
    expect(new Set(seen)).toEqual(new Set(["2 3 1"]))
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
