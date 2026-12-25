import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type { SongDto, UpdateSongInput } from "@/contracts/api"
import type { HeardClick, Pace } from "@/lib/metronome"
import SongPage from "@/pages/song/song-page"
import { makeSong, MEMBERS } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

/** Every count that was begun, and whether it goes on. */
let counts: {
  pace: Pace
  audible: boolean
  on: boolean
  click: (click: HeardClick) => void
  refuse: () => void
}[]

vi.mock("@/lib/metronome", async (original) => ({
  ...(await original<object>()),
  startMetronome: (
    pace: Pace,
    options: {
      audible: boolean
      onClick: (click: HeardClick) => void
      onRefused: () => void
    }
  ) => {
    const count = {
      pace,
      audible: options.audible,
      on: true,
      click: options.onClick,
      refuse: options.onRefused,
    }
    counts.push(count)
    return {
      changePace: (changed: Pace) => (count.pace = changed),
      changeSound: (audible: boolean) => (count.audible = audible),
      stop: () => (count.on = false),
    }
  },
}))

/** What YouTube tells the page, sent by the test. */
let events: {
  onReady: (e: { target: unknown }) => void
  onStateChange: (e: { data: number }) => void
}
const player = {
  playVideo: vi.fn(),
  pauseVideo: vi.fn(),
  setPlaybackRate: vi.fn(),
  getAvailablePlaybackRates: () => [0.5, 1],
  getCurrentTime: () => 0,
  getDuration: () => 60,
  destroy: vi.fn(),
}
vi.mock("@/pages/song/practice/youtube-api", async (original) => ({
  ...(await original<object>()),
  loadYouTubeApi: () =>
    Promise.resolve({
      Player: function (_: HTMLElement, options: { events: typeof events }) {
        events = options.events
        return player
      },
    }),
}))

beforeEach(() => {
  counts = []
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  cleanup()
  store.dispatch(api.util.resetApiState())
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  window.localStorage.clear()
})

/** Opens the song's page. `answer` is what the server says to a save. */
async function open(
  changes: Partial<SongDto> = {},
  {
    canManage = true,
    answer,
  }: {
    canManage?: boolean
    answer?: (body: UpdateSongInput) => Response | undefined
  } = {}
) {
  let song = makeSong({ tempo: 92, meter: "4/4", ...changes })
  const saved: UpdateSongInput[] = []
  stubApi(async (request) => {
    const path = new URL(request.url).pathname
    if (request.method === "PUT") {
      const body = (await request.json()) as UpdateSongInput
      saved.push(body)
      const refused = answer?.(body)
      if (refused) return refused
      song = { ...song, ...(body as Partial<SongDto>), version: 4 }
      return json(song)
    }
    if (path.endsWith("/songs")) return json([song])
    if (path.endsWith("/members")) return json(MEMBERS)
    if (path.endsWith(`/spaces/${song.spaceId}`))
      return json({
        id: song.spaceId,
        name: "Tình Ca",
        canManage,
        eventAt: "2099-01-13T12:30:00.000Z",
        myRole: "member",
        lineup: [{ id: "l", name: "Mở màn", songIds: [song.id] }],
      })
    return json({}, 404)
  })
  const router = createMemoryRouter(
    [{ path: "/app/shows/:spaceId/songs/:songId", element: <SongPage /> }],
    { initialEntries: [`/app/shows/${song.spaceId}/songs/${song.id}`] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  const heading = await screen.findByRole("heading", { name: "Tempo" })
  return { saved, tempo: within(heading.closest("section")!) }
}

const press = (name: string | RegExp) =>
  act(async () => fireEvent.click(screen.getByRole("button", { name })))
const tapBeat = () => screen.getByRole("button", { name: "Tap the beat" })
const number = () =>
  screen.getByRole("spinbutton", { name: "beats per minute" })
const running = () => counts.filter((count) => count.on)
/** Rises from one round of taps to the next, as time does. */
let clock = 0
const tapEvery = (ms: number, times: number, button: HTMLElement) => {
  clock += 10_000
  for (let i = 0; i < times; i++) {
    const down = new MouseEvent("pointerdown", { bubbles: true })
    Object.defineProperty(down, "timeStamp", { value: clock + i * ms })
    fireEvent(button, down)
  }
}

describe("the metronome of a song", () => {
  it("starts at the tempo of the show and stops with the same button", async () => {
    const { tempo } = await open()
    expect(
      tempo.getByText("beats per minute", { selector: ".sr-only" })
    ).toBeInTheDocument()
    await press("Start")
    expect(running()).toMatchObject([
      { pace: { tempo: 92, meter: "4/4" }, audible: true },
    ])
    expect(screen.getByText("Metronome on, 92")).toHaveAttribute(
      "role",
      "status"
    )
    act(() => counts[0].click({ bar: 0, beat: 2, click: 0, at: 1, late: 0 }))
    expect(screen.getByText("Metronome on, 92")).toBeInTheDocument()
    await press("Stop")
    expect(running()).toEqual([])
    expect(screen.getByText("Metronome off")).toBeInTheDocument()
  })

  it("stops under the finger that started it, on a phone where the rest is below the screen", async () => {
    await open()
    const button = screen.getByRole("button", { name: "Start the metronome" })
    fireEvent.click(button)
    expect(counts[0].on).toBe(true)
    expect(button).toHaveTextContent("Stop the metronome")
    fireEvent.click(button)
    expect(counts[0].on).toBe(false)
    expect(button).toHaveTextContent("Start the metronome")
  })

  it("only opens at the first press while nobody knows the tempo", async () => {
    await open({ tempo: null })
    const button = screen.getByRole("button", { name: "Open the metronome" })
    fireEvent.click(button)
    expect(counts).toHaveLength(0)
    expect(button).toHaveTextContent("Start the metronome")
  })

  it("never runs two counts, however fast it is pressed", async () => {
    await open()
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Start" }))
      fireEvent.click(screen.getByRole("button", { name: /^(Start|Stop)$/ }))
      fireEvent.click(screen.getByRole("button", { name: /^(Start|Stop)$/ }))
    })
    await act(async () => {})
    expect(running()).toHaveLength(1)
  })

  it("follows a new tempo while it counts", async () => {
    await open()
    await press("Start")
    await press("Faster")
    await press("Faster")
    await press("Slower")
    expect(number()).toHaveValue("93")
    expect(running()).toMatchObject([{ pace: { tempo: 93 } }])
    fireEvent.change(number(), { target: { value: "140" } })
    expect(running()).toMatchObject([{ pace: { tempo: 140 } }])
  })

  it("takes a typed number only when it is a tempo", async () => {
    await open()
    fireEvent.change(number(), { target: { value: "9" } })
    expect(number()).toHaveValue("9")
    expect(number()).toHaveAttribute("aria-valuenow", "92")
    fireEvent.change(number(), { target: { value: "999" } })
    fireEvent.blur(number())
    expect(number()).toHaveValue("260")
    fireEvent.change(number(), { target: { value: "abc" } })
    fireEvent.blur(number())
    expect(number()).toHaveValue("260")
  })

  it("lets the number be dragged sideways, and a small slip is no drag", async () => {
    await open()
    const at = (clientX: number) => ({ clientX, button: 0, pointerId: 1 })
    fireEvent.pointerDown(number(), at(100))
    fireEvent.pointerMove(number(), at(105))
    expect(number()).toHaveValue("92")
    fireEvent.pointerMove(number(), at(140))
    expect(number()).toHaveValue("102")
    fireEvent.pointerMove(number(), at(-900))
    expect(number()).toHaveValue("30")
    fireEvent.pointerUp(number(), at(-900))
    fireEvent.pointerMove(number(), at(300))
    expect(number()).toHaveValue("30")
  })

  it("goes on while a step is held, and does nothing when a scroll begins there", async () => {
    await open()
    const faster = screen.getByRole("button", { name: "Faster" })
    vi.useFakeTimers()
    try {
      fireEvent.pointerDown(faster, { button: 0 })
      fireEvent.pointerCancel(faster)
      act(() => vi.advanceTimersByTime(1000))
      expect(number()).toHaveValue("92")
      fireEvent.pointerDown(faster, { button: 0 })
      for (const ms of [400, 70, 70, 70]) act(() => vi.advanceTimersByTime(ms))
      fireEvent.pointerUp(faster)
      fireEvent.click(faster, { detail: 1 })
      expect(number()).toHaveValue("96")
      fireEvent.pointerDown(faster, { button: 0 })
      fireEvent.pointerUp(faster)
      fireEvent.click(faster, { detail: 1 })
      expect(number()).toHaveValue("97")
    } finally {
      vi.useRealTimers()
    }
  })

  it("goes on in silence when the browser refuses the sound, and says so", async () => {
    await open()
    await press("Start")
    act(() => counts[0].refuse())
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your browser is blocking the sound"
    )
    expect(running()).toHaveLength(1)
  })

  it("goes on in the same bar when the sound is switched while it counts", async () => {
    await open()
    await press("Start")
    const sound = screen.getByRole("switch", { name: "Sound" })
    fireEvent.click(sound)
    expect(running()).toMatchObject([{ audible: false }])
    fireEvent.click(sound)
    expect(running()).toMatchObject([{ audible: true }])
    expect(counts).toHaveLength(1)
  })

  it("keeps the screen on only while it counts", async () => {
    const release = vi.fn(() => Promise.resolve())
    const request = vi.fn(() => Promise.resolve({ released: false, release }))
    vi.stubGlobal("navigator", {
      ...window.navigator,
      userAgent: "test",
      wakeLock: { request },
    })
    await open()
    expect(request).not.toHaveBeenCalled()
    await press("Start")
    expect(request).toHaveBeenCalledTimes(1)
    await press("Stop")
    expect(release).toHaveBeenCalledTimes(1)
  })

  it("stops when the song is edited", async () => {
    await open()
    await press("Start")
    await press("Edit")
    expect(running()).toEqual([])
  })

  it("remembers that this device wants no sound", async () => {
    await open()
    fireEvent.click(screen.getByRole("switch", { name: "Sound" }))
    await press("Start")
    expect(running()).toMatchObject([{ audible: false }])
    cleanup()
    await open()
    expect(screen.getByRole("switch", { name: "Sound" })).not.toBeChecked()
  })
})

describe("another tempo", () => {
  it("is found by tapping, changes nothing for others and has a way back", async () => {
    const { saved, tempo } = await open()
    tapEvery(500, 5, tapBeat())
    expect(number()).toHaveValue("120")
    expect(tempo.getByText("The show uses 92 BPM.")).toBeInTheDocument()
    await press("Back to 92\u00a0BPM")
    expect(number()).toHaveValue("92")
    expect(tempo.queryByText(/^The show uses/)).not.toBeInTheDocument()
    expect(saved).toEqual([])
  })

  it("waits while somebody taps over it, and begins again two beats after the last tap", async () => {
    await open()
    await press("Start")
    vi.useFakeTimers()
    try {
      const tap = tapBeat()
      tapEvery(500, 1, tap)
      expect(running()).toEqual([])
      expect(tap).toHaveTextContent("Keep tapping")
      tapEvery(500, 4, tap)
      act(() => vi.advanceTimersByTime(900))
      expect(running()).toEqual([])
      act(() => vi.advanceTimersByTime(30))
      expect(running()).toMatchObject([{ pace: { tempo: 120 } }])
      act(() => vi.advanceTimersByTime(3000))
      expect(tap).toHaveTextContent("Tap the beat")
    } finally {
      vi.useRealTimers()
    }
  })

  it("starts nothing by itself when somebody only taps, or stops in between", async () => {
    await open()
    await press("Start")
    vi.useFakeTimers()
    try {
      tapEvery(500, 3, tapBeat())
      fireEvent.click(screen.getByRole("button", { name: "Stop" }))
      act(() => vi.advanceTimersByTime(5000))
      tapEvery(500, 3, tapBeat())
      act(() => vi.advanceTimersByTime(5000))
      expect(running()).toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })

  it("leaves the focus on Start when its buttons go away", async () => {
    await open()
    for (const name of [
      "Back to 92\u00a0BPM",
      "Use 93\u00a0BPM for the show",
    ]) {
      await press("Faster")
      await press(name)
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Start" })).toHaveFocus()
      )
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
    }
  })

  it("can be kept for the show by those who may edit the song", async () => {
    const { saved, tempo } = await open({ tone: "Am" })
    await press("Faster")
    await press("Use 93\u00a0BPM for the show")
    await waitFor(() =>
      expect(saved).toMatchObject([
        { version: 3, tone: "Am", tempo: 93, meter: "4/4" },
      ])
    )
    // While it is being saved the button says "Saving…", so the new tempo comes last.
    expect(await tempo.findByText("93")).toBeInTheDocument()
    expect(tempo.queryByText(/for the show$/)).not.toBeInTheDocument()
  })

  it("is only a try for everyone else", async () => {
    await open({}, { canManage: false })
    await press("Faster")
    expect(screen.getByText("The show uses 92 BPM.")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /for the show/ })
    ).not.toBeInTheDocument()
  })

  /** A server where Minh An saved first. */
  const openLate = (theirs: Partial<SongDto>) => {
    const newer = makeSong({
      version: 9,
      tempo: 92,
      meter: "4/4",
      updatedBy: { memberId: "m", name: "Minh An" } as SongDto["updatedBy"],
      updatedAt: new Date().toISOString(),
      ...theirs,
    })
    return open(
      {},
      {
        answer: (body) =>
          body.version === 9
            ? undefined
            : json(
                {
                  type: "about:blank",
                  title: "Conflict",
                  status: 409,
                  code: "conflict/stale-version",
                  current: newer,
                },
                409
              ),
      }
    )
  }

  it("says who set another tempo in the meantime, and shows theirs", async () => {
    const { saved, tempo } = await openLate({ tempo: 88 })
    await press("Faster")
    await press("Use 93\u00a0BPM for the show")
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Minh An has just changed the tempo to 88 BPM in 4/4. Choose again to use yours."
    )
    expect(await tempo.findByText("The show uses 88 BPM.")).toBeInTheDocument()
    await press("Use 93\u00a0BPM for the show")
    await waitFor(() =>
      expect(saved[1]).toMatchObject({ version: 9, tempo: 93 })
    )
  })

  it("can be dropped for the tempo that somebody else set", async () => {
    await openLate({ tempo: 88 })
    await press("Faster")
    await press("Use 93\u00a0BPM for the show")
    await screen.findByRole("button", { name: "Back to 88\u00a0BPM" })
    await press("Back to 88\u00a0BPM")
    expect(number()).toHaveValue("88")
  })

  it("goes on top of what somebody else changed in the rest of the song", async () => {
    const { saved } = await openLate({ notes: "Slower at the end" })
    await press("Faster")
    await press("Use 93\u00a0BPM for the show")
    await waitFor(() => expect(saved).toHaveLength(2))
    expect(saved[1]).toMatchObject({
      version: 9,
      tempo: 93,
      notes: "Slower at the end",
    })
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})

describe("a song without a tempo", () => {
  it("says so once, how to find it, and counts from 100", async () => {
    await open({ tempo: null, meter: null })
    expect(
      screen.getByText("No tempo yet. Sing the song and tap along to find it.")
    ).toBeInTheDocument()
    await press("Start")
    expect(running()).toMatchObject([{ pace: { tempo: 100, meter: null } }])
    expect(
      screen.queryByRole("button", { name: /for the show/ })
    ).not.toBeInTheDocument()
  })

  it("takes people to the recording, where tapping along works", async () => {
    await open({
      tempo: null,
      meter: null,
      recordingUrl: "https://youtu.be/dQw4w9WgXcQ",
    })
    await press("Play and tap along")
    act(() => events.onReady({ target: player }))
    act(() => events.onStateChange({ data: 1 }))
    expect(screen.getByRole("button", { name: "Pause" })).toHaveFocus()
    const deck = within(screen.getByRole("region", { name: "Practise" }))
    tapEvery(600, 4, deck.getByRole("button", { name: "Tap the beat" }))
    expect(deck.getByText("100 beats per minute")).toBeInTheDocument()
    await act(async () =>
      fireEvent.click(
        deck.getByRole("button", { name: "Use 100\u00a0BPM for the show" })
      )
    )
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /for the show/ })
      ).not.toBeInTheDocument()
    )
    expect(screen.queryByText(/^No tempo yet/)).not.toBeInTheDocument()
  })

  it("has a way back from a try", async () => {
    await open({ tempo: null, meter: null })
    await press("Faster")
    expect(number()).toHaveValue("101")
    await press("Undo")
    expect(number()).toHaveValue("100")
    expect(
      screen.queryByRole("button", { name: /for the show/ })
    ).not.toBeInTheDocument()
  })

  it("tells members who can save what they found", async () => {
    await open({ tempo: null, meter: null }, { canManage: false })
    tapEvery(750, 4, tapBeat())
    expect(
      screen.getByText("A show admin can save 80 BPM for everyone.")
    ).toBeInTheDocument()
  })
})

describe("the recording and the metronome", () => {
  const openRecording = async () => {
    await open({ recordingUrl: "https://youtu.be/dQw4w9WgXcQ" })
    await press("Play")
    act(() => events.onReady({ target: player }))
    act(() => events.onStateChange({ data: 1 }))
  }

  it("take turns", async () => {
    await open({ recordingUrl: "https://youtu.be/dQw4w9WgXcQ" })
    await press("Start")
    await press("Play")
    expect(running()).toEqual([])
    act(() => events.onReady({ target: player }))
    act(() => events.onStateChange({ data: 1 }))
    await press("Start")
    expect(player.pauseVideo).toHaveBeenCalledTimes(1)
    act(() => events.onStateChange({ data: 2 }))
    expect(running()).toHaveLength(1)
    act(() => events.onStateChange({ data: 1 }))
    expect(running()).toEqual([])
  })

  it("leaves the recording alone when only the picture runs", async () => {
    await openRecording()
    fireEvent.click(screen.getByRole("switch", { name: "Sound" }))
    await press("Start")
    expect(player.pauseVideo).not.toHaveBeenCalled()
    // Loading more of the video is not a new start.
    act(() => events.onStateChange({ data: 3 }))
    act(() => events.onStateChange({ data: 1 }))
    expect(running()).toHaveLength(1)
    await act(async () =>
      fireEvent.click(screen.getByRole("switch", { name: "Sound" }))
    )
    expect(player.pauseVideo).toHaveBeenCalled()
    expect(running()).toMatchObject([{ audible: true }])
  })

  it("leaves the keys of the metronome to the metronome", async () => {
    await openRecording()
    fireEvent.click(screen.getByRole("switch", { name: "Sound" }))
    await press("Start")
    vi.clearAllMocks()
    const time = screen.getByRole("combobox", { name: "Time signature" })
    fireEvent.click(time)
    for (const control of [
      screen.getByRole("switch", { name: "Sound", hidden: true }),
      time,
      await screen.findByRole("option", { name: "3/4" }),
    ])
      fireEvent.keyDown(control, { key: " " })
    expect(player.pauseVideo).not.toHaveBeenCalled()
    expect(player.playVideo).not.toHaveBeenCalled()
  })

  it("finds the real tempo by tapping along with a slowed down recording", async () => {
    await openRecording()
    const deck = within(screen.getByRole("region", { name: "Practise" }))
    const tap = deck.getByRole("button", { name: "Tap the beat" })
    tapEvery(1000, 4, tap)
    expect(number()).toHaveValue("60")
    expect(player.pauseVideo).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Speed, 100 percent" }))
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "50%" }))
    tapEvery(1000, 4, tap)
    expect(number()).toHaveValue("120")
    expect(deck.getByText("120 beats per minute")).toBeInTheDocument()
  })
})
