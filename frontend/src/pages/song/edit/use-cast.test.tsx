import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { songsApi } from "@/app/api/endpoints/songs"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"
import type { MemberDto, SongDto, UpdateSongInput } from "@/contracts/api"
import { notify } from "@/lib/notify"
import {
  useCast,
  useCastNewcomer,
  useRemovePart,
} from "@/pages/song/edit/use-cast"
import { AN, makeSong, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const wrapper = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>{children}</Provider>
)
const LY = "00000000-0000-4000-8000-000000000003"
const SONG = makeSong({
  title: "Về Ăn Cơm",
  parts: [
    { id: "b", name: "Bass", memberIds: [] },
    { id: "d", name: "Drums", memberIds: [] },
  ],
})
const SID = SONG.spaceId
const peopleOn = (song: SongDto | undefined) =>
  Object.fromEntries(song?.parts.map((p) => [p.name, p.memberIds]) ?? [])

/** Keeps one song like the real server: a change made for an older version is refused. */
function songServer({
  broken = 0,
  /** So many times somebody else is a moment faster. */
  rivals = 0,
} = {}) {
  let song = SONG
  let failures = broken
  const log: string[] = []
  let answerTo: (() => void) | null = null
  const held: Promise<void>[] = []
  stubApi(async (request) => {
    const path = new URL(request.url).pathname.replace(`/api/spaces/${SID}`, "")
    if (request.method !== "GET") log.push(`${request.method} ${path}`)
    if (path === "/songs") return json([song])
    if (path === "/members")
      return request.method === "GET"
        ? json(MEMBERS)
        : json({
            added: [{ ...MEMBERS[0], memberId: LY, name: "Ly" }],
          })
    if (path === "/members/take-back") return json({ takenBackIds: [LY] })
    const body = (await request.json()) as UpdateSongInput
    await held.shift()
    await new Promise((resolve) => setTimeout(resolve, 5))
    if (failures > 0) {
      failures--
      log.push("500")
      return json({ status: 500, code: "internal" }, 500)
    }
    if (rivals > 0) {
      rivals--
      song = { ...song, version: song.version + 1 }
    }
    if (body.version !== song.version) {
      log.push("409")
      return json(
        { status: 409, code: "conflict/stale-version", current: song },
        409
      )
    }
    song = { ...song, ...body, version: song.version + 1 } as SongDto
    return json(song)
  })
  return {
    log,
    people: () => peopleOn(song),
    parts: () => song.parts,
    /** Somebody else saves the song while this page still shows the old one. */
    change: (changes: Partial<SongDto>) => {
      song = { ...song, ...changes, version: song.version + 1 }
    },
    /** The next save waits until the returned function is called. */
    hold: () => {
      held.push(new Promise((resolve) => (answerTo = resolve)))
      return () => answerTo?.()
    },
  }
}

/** What the page shows. */
const onScreen = () =>
  peopleOn(songsApi.endpoints.listSongs.select(SID)(store.getState()).data?.[0])

async function open() {
  await store.dispatch(songsApi.endpoints.listSongs.initiate(SID))
  await store.dispatch(spacesApi.endpoints.listSpaceMembers.initiate(SID))
  return renderHook(
    () => ({
      cast: useCast(),
      castNewcomer: useCastNewcomer(),
      removePart: useRemovePart(),
    }),
    { wrapper }
  )
}

const undo = vi.spyOn(notify, "undo")
const error = vi.spyOn(notify, "error")
const line = vi.spyOn(notify, "line")
const closeUndo = vi.fn()
beforeEach(() => {
  undo.mockReturnValue(closeUndo)
  error.mockReturnValue(() => {})
})
afterEach(() => {
  cleanup()
  act(() => void store.dispatch(songsApi.util.resetApiState()))
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe("useCast", () => {
  it("keeps both when two parts of one song are cast right after each other", async () => {
    const server = songServer()
    const { result } = await open()
    await act(() =>
      Promise.all([
        result.current.cast(SONG, "Bass", [NGOC]),
        result.current.cast(SONG, "Drums", [AN]),
      ])
    )
    expect(server.log).not.toContain("409")
    expect(server.people()).toEqual({ Bass: [NGOC], Drums: [AN] })
    expect(error).not.toHaveBeenCalled()
  })

  it("finds the part again, for the change and for Undo, when the club gives it another name meanwhile", async () => {
    const server = songServer()
    const { result } = await open()
    server.change({
      parts: SONG.parts.map((p) =>
        p.id === "d" ? { ...p, name: "Trống" } : p
      ),
    })
    await act(() => result.current.cast(SONG, "Drums", [AN]))
    expect(server.log).toContain("409")
    expect(server.people()).toEqual({ Bass: [], Trống: [AN] })
    await act(async () => undo.mock.calls[0][1]())
    await waitFor(() =>
      expect(server.people()).toEqual({ Bass: [], Trống: [] })
    )
  })

  it("shows every tap at once and sends one request at a time", async () => {
    const server = songServer()
    const answer = server.hold()
    const { result } = await open()
    let saved: Promise<unknown> = Promise.resolve()
    act(() => void result.current.cast(SONG, "Bass", [NGOC]))
    act(() => void result.current.cast(SONG, "Drums", [AN]))
    act(() => {
      saved = result.current.cast(SONG, "Drums", [AN, NGOC])
    })
    expect(onScreen()).toEqual({ Bass: [NGOC], Drums: [AN, NGOC] })
    await waitFor(() => expect(server.log).toHaveLength(1))
    // A list that was read before the answer does not take the taps back.
    await act(() =>
      store.dispatch(
        songsApi.endpoints.listSongs.initiate(SID, { forceRefetch: true })
      )
    )
    expect(onScreen()).toEqual({ Bass: [NGOC], Drums: [AN, NGOC] })
    answer()
    await act(() => saved)
    // What waited went together.
    expect(server.log).toHaveLength(2)
    expect(server.people()).toEqual({ Bass: [NGOC], Drums: [AN, NGOC] })
  })

  it("goes on when the page is left", async () => {
    const server = songServer()
    const { result, unmount } = await open()
    let saved: Promise<unknown> = Promise.resolve()
    act(() => {
      void result.current.cast(SONG, "Bass", [NGOC])
      saved = result.current.cast(SONG, "Drums", [AN])
    })
    unmount()
    await act(() => saved)
    expect(server.people()).toEqual({ Bass: [NGOC], Drums: [AN] })
  })

  it("puts the change on top of what somebody else saved first", async () => {
    const server = songServer()
    const { result } = await open()
    server.change({
      title: "Về ăn cơm nhé",
      parts: [
        { id: "b", name: "Bass", memberIds: [AN] },
        { id: "d", name: "Drums", memberIds: [LY] },
      ],
    })
    await act(() => result.current.cast(SONG, "Bass", [NGOC]))
    expect(server.log).toContain("409")
    expect(server.people()).toEqual({ Bass: [AN, NGOC], Drums: [LY] })
    expect(onScreen()).toEqual({ Bass: [AN, NGOC], Drums: [LY] })
    expect(error).not.toHaveBeenCalled()
  })

  it("tries again when the next save is too late as well, but not for ever", async () => {
    const server = songServer({ rivals: 2 })
    const { result } = await open()
    await act(() => result.current.cast(SONG, "Bass", [NGOC]))
    expect(server.log.filter((line) => line === "409")).toHaveLength(2)
    expect(server.people()).toEqual({ Bass: [NGOC], Drums: [] })
    expect(error).not.toHaveBeenCalled()

    vi.unstubAllGlobals()
    const busy = songServer({ rivals: Infinity })
    await act(() => result.current.cast(SONG, "Drums", [AN]))
    expect(busy.log.filter((line) => line === "409")).toHaveLength(5)
    expect(error).toHaveBeenCalledOnce()
  })

  it("puts the part back when it cannot be saved, says so, and tries again on request", async () => {
    const server = songServer({ broken: 1 })
    const { result } = await open()
    await act(() => result.current.cast(SONG, "Bass", [NGOC]))
    expect(onScreen()).toEqual({ Bass: [], Drums: [] })
    expect(error).toHaveBeenCalledExactlyOnceWith(
      "Couldn't save Bass in “Về Ăn Cơm”.",
      expect.anything()
    )
    expect(closeUndo).toHaveBeenCalled()
    act(() => error.mock.calls[0][1]?.retry?.())
    expect(onScreen()).toEqual({ Bass: [NGOC], Drums: [] })
    await waitFor(() =>
      expect(server.people()).toEqual({ Bass: [NGOC], Drums: [] })
    )
  })

  it("undoes its own change and nothing else", async () => {
    const server = songServer()
    const { result } = await open()
    await act(() => result.current.cast(SONG, "Bass", [NGOC]))
    expect(undo).toHaveBeenLastCalledWith(
      "Added Mỹ Ngọc to Bass in “Về Ăn Cơm”",
      expect.any(Function),
      undefined
    )
    const undoBass = undo.mock.lastCall![1]
    await act(() => result.current.cast(SONG, "Drums", [AN]))
    act(undoBass)
    expect(onScreen()).toEqual({ Bass: [], Drums: [AN] })
    await waitFor(() =>
      expect(server.people()).toEqual({ Bass: [], Drums: [AN] })
    )
  })

  it("adds a part the song does not have, and takes it away again on undo", async () => {
    const server = songServer()
    const { result } = await open()
    await act(() => result.current.cast(SONG, "Violin", [AN]))
    expect(server.people()).toEqual({ Bass: [], Drums: [], Violin: [AN] })
    act(undo.mock.lastCall![1])
    await waitFor(() =>
      expect(server.people()).toEqual({ Bass: [], Drums: [] })
    )
  })
})

describe("useRemovePart", () => {
  const TWINS: SongDto = {
    ...SONG,
    parts: [
      { id: "g1", name: "Guitar", memberIds: [AN] },
      { id: "b", name: "Bass", memberIds: [NGOC] },
      { id: "g2", name: "guitar", memberIds: [NGOC] },
    ],
  }
  /** The page and the server both start with this song. */
  async function openWith(song: SongDto, options?: { broken: number }) {
    const server = songServer(options)
    server.change({ parts: song.parts })
    return { server, ...(await open()), song: { ...song, version: 4 } }
  }

  it("removes one of two parts of one name, and Undo puts it back where it was", async () => {
    const { server, result, song } = await openWith(TWINS)
    await act(() => result.current.removePart(song, [song.parts[0]]))
    expect(server.parts()).toEqual(TWINS.parts.slice(1))
    expect(undo).toHaveBeenLastCalledWith(
      "Removed Guitar from “Về Ăn Cơm”",
      expect.any(Function),
      undefined
    )
    act(undo.mock.lastCall![1])
    await waitFor(() => expect(server.parts()).toEqual(TWINS.parts))
  })

  it("removes both together with one Undo", async () => {
    const { server, result, song } = await openWith(TWINS)
    await act(() =>
      result.current.removePart(song, [song.parts[0], song.parts[2]])
    )
    expect(server.log).toHaveLength(1)
    expect(server.parts()).toEqual([TWINS.parts[1]])
    expect(undo).toHaveBeenCalledOnce()
    act(undo.mock.lastCall![1])
    await waitFor(() => expect(server.parts()).toEqual(TWINS.parts))
  })

  it("says so when it was the last part", async () => {
    const song = { ...SONG, parts: SONG.parts.slice(0, 1) }
    const { result } = await openWith(song)
    await act(() => result.current.removePart(song, song.parts))
    expect(undo).toHaveBeenLastCalledWith(
      "Removed Bass from “Về Ăn Cơm”",
      expect.any(Function),
      "The song has no parts left."
    )
  })

  it("goes with whoever was put on it a moment ago", async () => {
    const server = songServer()
    const answer = server.hold()
    const { result } = await open()
    act(() => void result.current.cast(SONG, "Bass", [NGOC]))
    const now = songsApi.endpoints.listSongs.select(SID)(store.getState())
      .data![0]
    let saved: Promise<unknown> = Promise.resolve()
    act(() => {
      saved = result.current.removePart(now, [now.parts[0]])
    })
    expect(onScreen()).toEqual({ Drums: [] })
    answer()
    await act(() => saved)
    expect(server.people()).toEqual({ Drums: [] })
    act(undo.mock.lastCall![1])
    await waitFor(() =>
      expect(server.people()).toEqual({ Bass: [NGOC], Drums: [] })
    )
  })

  it("leaves the part when somebody else has just put a person on it, and says so", async () => {
    const server = songServer()
    const { result } = await open()
    server.change({
      parts: [{ id: "b", name: "Bass", memberIds: [LY] }, SONG.parts[1]],
    })
    await act(() => result.current.removePart(SONG, [SONG.parts[0]]))
    expect(server.people()).toEqual({ Bass: [LY], Drums: [] })
    expect(onScreen()).toEqual({ Bass: [LY], Drums: [] })
    expect(closeUndo).toHaveBeenCalled()
    expect(line).toHaveBeenCalledExactlyOnceWith(
      "Someone was just added to Bass in “Về Ăn Cơm”, so the part stays."
    )
  })

  it("leaves both of one name when somebody else has just put a person on one, and says so", async () => {
    const { server, result, song } = await openWith(TWINS)
    const [first, bass, second] = TWINS.parts
    const now = [first, bass, { ...second, memberIds: [NGOC, LY] }]
    server.change({ parts: now })
    await act(() => result.current.removePart(song, [first, second]))
    expect(server.parts()).toEqual(now)
    expect(onScreen()).toEqual({
      Guitar: [AN],
      Bass: [NGOC],
      guitar: [NGOC, LY],
    })
    expect(closeUndo).toHaveBeenCalled()
    expect(line).toHaveBeenCalledExactlyOnceWith(
      "Someone was just added to Guitar in “Về Ăn Cơm”, so the part stays."
    )
  })

  it.each([
    ["once it is saved", false],
    ["before it is saved", true],
  ])(
    "brings back nobody whom somebody else had just taken off, undone %s",
    async (_when, isEarly) => {
      const { server, result, song } = await openWith({
        ...SONG,
        parts: [
          { id: "b", name: "Bass", memberIds: [NGOC, AN] },
          SONG.parts[1],
        ],
      })
      const theirs = [{ ...song.parts[0], memberIds: [AN] }, song.parts[1]]
      server.change({ parts: theirs })
      const answer = server.hold()
      let saved: Promise<unknown> = Promise.resolve()
      act(() => {
        saved = result.current.removePart(song, [song.parts[0]])
      })
      if (isEarly) act(undo.mock.lastCall![1])
      answer()
      await act(() => saved)
      expect(server.log).toContain("409")
      if (!isEarly) {
        expect(server.people()).toEqual({ Drums: [] })
        act(undo.mock.lastCall![1])
      }
      await waitFor(() => expect(server.parts()).toEqual(theirs))
      expect(onScreen()).toEqual({ Bass: [AN], Drums: [] })
      expect(line).not.toHaveBeenCalled()
    }
  )

  it("joins a part of the same name that somebody has added since", async () => {
    const { server, result, song } = await openWith(TWINS)
    await act(() => result.current.removePart(song, [song.parts[0]]))
    const added = { id: "new", name: "GUITAR", memberIds: [LY] }
    server.change({ parts: [...TWINS.parts.slice(1), added] })
    act(undo.mock.lastCall![1])
    await waitFor(() =>
      expect(server.parts()).toEqual([
        ...TWINS.parts.slice(1),
        { ...added, memberIds: [LY, AN] },
      ])
    )
  })

  it("still goes when somebody else has changed something else", async () => {
    const server = songServer()
    const { result } = await open()
    server.change({
      parts: [SONG.parts[0], { ...SONG.parts[1], memberIds: [LY] }],
    })
    await act(() => result.current.removePart(SONG, [SONG.parts[0]]))
    expect(server.log).toContain("409")
    expect(server.people()).toEqual({ Drums: [LY] })
    expect(line).not.toHaveBeenCalled()
  })

  it("says without network that a part was not removed, and which people were not saved", async () => {
    const { server, result, song } = await openWith(TWINS)
    const answer = server.hold()
    let saved: Promise<unknown> = Promise.resolve()
    act(() => void result.current.cast(song, "Bass", [AN]))
    await waitFor(() => expect(server.log).toHaveLength(1))
    act(() => {
      void result.current.removePart(song, [song.parts[0]])
      saved = result.current.cast(song, "Violin", [AN])
    })
    const online = globalThis.fetch
    answer()
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch")
    })
    await act(() => saved)
    expect(error).toHaveBeenCalledExactlyOnceWith(
      "Couldn't remove Guitar from “Về Ăn Cơm”. Couldn't save Violin in “Về Ăn Cơm”. You're offline. Try again when you're connected.",
      expect.anything()
    )
    vi.stubGlobal("fetch", online)
    act(() => error.mock.calls[0][1]?.retry?.())
    await waitFor(() =>
      expect(server.people()).toEqual({
        Bass: [AN],
        guitar: [NGOC],
        Violin: [AN],
      })
    )
  })

  it("comes back when it cannot be saved, and tries again on request", async () => {
    const { server, result, song } = await openWith(TWINS, { broken: 1 })
    await act(() =>
      result.current.removePart(song, [song.parts[0], song.parts[2]])
    )
    expect(server.parts()).toEqual(TWINS.parts)
    expect(error).toHaveBeenCalledExactlyOnceWith(
      "Couldn't remove Guitar from “Về Ăn Cơm”.",
      expect.anything()
    )
    act(() => error.mock.calls[0][1]?.retry?.())
    await waitFor(() => expect(server.parts()).toEqual([TWINS.parts[1]]))
  })
})

describe("useCastNewcomer", () => {
  const newcomer = { id: LY, name: "Ly" } as MemberDto

  it("adds somebody to the show and then to the part, and undoes both the other way round", async () => {
    const server = songServer()
    const { result } = await open()
    await act(() => result.current.castNewcomer(SONG, "Bass", newcomer, []))
    expect(server.log).toEqual(["POST /members", `PUT /songs/${SONG.id}`])
    expect(server.people().Bass).toEqual([LY])
    expect(undo).toHaveBeenLastCalledWith(
      "Added Ly to the show, on Bass in “Về Ăn Cơm”",
      expect.any(Function),
      undefined
    )
    act(undo.mock.lastCall![1])
    await waitFor(() => expect(server.log).toContain("POST /members/take-back"))
    expect(server.log.slice(2)).toEqual([
      `PUT /songs/${SONG.id}`,
      "POST /members/take-back",
    ])
    expect(server.people().Bass).toEqual([])
  })
})
