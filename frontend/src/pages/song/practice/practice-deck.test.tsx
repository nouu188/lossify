import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { PracticeDeck } from "@/pages/song/practice/practice-deck"
import { AN, makeSong, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import { inVietnamese } from "@/test/languages"

/** What YouTube's player tells the page, sent by the test. */
let events: {
  onReady: (e: { target: unknown }) => void
  onStateChange: (e: { data: number }) => void
  onError: (e: { data: number }) => void
}
let leaveScreen: () => void
/** The lower edges of the video and of what is left of the window over the picture dock. */
let scrolled: (video: number, free: number) => void
let watched: IntersectionObserverInit | undefined
const player = {
  playVideo: vi.fn(),
  pauseVideo: vi.fn(),
  seekTo: vi.fn(),
  setPlaybackRate: vi.fn(),
  getAvailablePlaybackRates: () => [0.75, 1],
  getCurrentTime: () => 0,
  getDuration: () => 60,
  destroy: vi.fn(),
}

let isOffline = false
vi.mock("@/pages/song/practice/youtube-api", async (original) => ({
  ...(await original<object>()),
  loadYouTubeApi: () =>
    isOffline
      ? Promise.reject(new Error("offline"))
      : Promise.resolve({
          Player: function (
            _slot: HTMLElement,
            options: { events: typeof events }
          ) {
            events = options.events
            return player
          },
        }),
}))

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(
        report: (entries: object[]) => void,
        options?: IntersectionObserverInit
      ) {
        watched = options
        leaveScreen = () => report([{ isIntersecting: false }])
        scrolled = (video, free) =>
          report([
            {
              isIntersecting: true,
              boundingClientRect: { bottom: video },
              rootBounds: { bottom: free },
            },
          ])
      }
      observe() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  isOffline = false
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const song = makeSong({ recordingUrl: "https://youtu.be/dQw4w9WgXcQ" })
const show = (shown = song) =>
  render(
    <Provider store={store}>
      <MemoryRouter>
        <PracticeDeck
          song={shown}
          members={MEMBERS}
          meId={AN}
          heading={<h1>{song.title}</h1>}
          onTap={() => {}}
          tapResult={null}
        />
      </MemoryRouter>
    </Provider>
  )
const start = () =>
  act(async () => fireEvent.click(screen.getByRole("button", { name: "Play" })))
const ready = () => act(() => events.onReady({ target: player }))
const report = (state: number) =>
  act(() => events.onStateChange({ data: state }))

describe("PracticeDeck", () => {
  it("says who sings a part where one jumps to it, and lets people be chosen before it plays", () => {
    const cue = { label: "Verse", atSec: 15 }
    show({
      ...song,
      cues: [
        { ...cue, id: "a", memberIds: [NGOC] },
        { ...cue, id: "b", label: "Chorus", memberIds: [AN, NGOC, "gone"] },
        { ...cue, id: "c", label: "Outro", memberIds: [] },
      ],
    })
    expect(screen.getByRole("button", { name: "Verse Ngọc" })).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Chorus An (you), Ngọc +1" })
    ).toBeVisible()
    fireEvent.click(
      screen.getByRole("button", { name: "Mark parts and people" })
    )
    expect(
      screen.getByRole("button", { name: "Add people to Outro at 0:15" })
    ).toBeVisible()
  })

  it("says that it is loading until the player is ready", async () => {
    show()
    await start()
    expect(screen.getByText("Loading the recording…")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Loading the recording" })
    ).toHaveAttribute("aria-disabled", "true")
    ready()
    report(1)
    expect(screen.queryByText("Loading the recording…")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument()
  })

  it("offers another try when the player never answers", async () => {
    vi.useFakeTimers()
    show()
    await start()
    act(() => vi.advanceTimersByTime(20_000))
    vi.useRealTimers()
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't reach YouTube."
    )
    expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument()
  })

  it("stands still while another try fails, and says for a moment that it loads", async () => {
    vi.useFakeTimers()
    isOffline = true
    show()
    await start()
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
    await wait(400)
    const again = screen.getByRole("button", { name: "Try again" })
    await act(async () => fireEvent.click(again))
    await wait(350)
    expect(screen.getByText("Loading the recording…")).toBeInTheDocument()
    // They would push the page down and go again with the failure.
    expect(screen.queryByRole("slider")).not.toBeInTheDocument()
    await wait(50)
    expect(screen.getByRole("alert")).toBeInTheDocument()

    isOffline = false
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    await wait(0)
    ready()
    expect(screen.getByRole("slider")).toBeInTheDocument()
    vi.useRealTimers()
  })

  it("says why it stopped when the video left the screen", async () => {
    show()
    await start()
    ready()
    act(() => leaveScreen())
    expect(screen.queryByText(/^Paused/)).not.toBeInTheDocument()
    report(1)
    act(() => leaveScreen())
    report(2)
    expect(player.pauseVideo).toHaveBeenCalled()
    expect(
      screen.getByText(
        "Paused. YouTube only plays while the video is on screen."
      )
    ).toBeInTheDocument()
    report(1)
    expect(screen.queryByText(/^Paused/)).not.toBeInTheDocument()
  })

  it("stops as soon as the picture dock lies on the video", async () => {
    const page = document.documentElement
    page.style.setProperty("--dock-covers", "300px")
    try {
      show()
      await start()
      ready()
      report(1)
      expect(watched?.rootMargin).toBe("0% 0% -300px")
      act(() => scrolled(400, 440))
      expect(player.pauseVideo).not.toHaveBeenCalled()
      act(() => scrolled(500, 440))
      expect(player.pauseVideo).toHaveBeenCalled()
    } finally {
      page.style.removeProperty("--dock-covers")
    }
  })

  it("lets a video play that reaches below the window while there is no dock", async () => {
    show()
    await start()
    ready()
    report(1)
    act(() => scrolled(500, 440))
    expect(player.pauseVideo).not.toHaveBeenCalled()
  })

  it("gives a new player the speed that is on the button", async () => {
    show()
    await start()
    ready()
    fireEvent.click(screen.getByRole("button", { name: "Speed, 100 percent" }))
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "75%" }))
    act(() => events.onError({ data: 5 }))
    expect(
      screen.getByRole("link", { name: "Open the recording youtu.be" })
    ).toHaveAttribute("href", song.recordingUrl)
    player.setPlaybackRate.mockClear()
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    )
    ready()
    expect(player.setPlaybackRate).toHaveBeenCalledWith(0.75)
  })

  it("keeps its reason, the loop and the player when the language changes", async () => {
    show()
    await start()
    ready()
    report(1)
    fireEvent.click(screen.getByRole("button", { name: "Repeat" }))
    expect(screen.getByRole("status")).toHaveTextContent(
      "Repeating from 0:00. Choose “To here” where it should stop."
    )
    inVietnamese()
    expect(player.destroy).not.toHaveBeenCalled()
    expect(screen.getByRole("status")).toHaveTextContent(
      "Đang lặp từ 0:00. Chọn “Hết đoạn” khi đến cuối đoạn."
    )
    expect(screen.getByRole("button", { name: "Hết đoạn" })).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Tốc độ, 100 phần trăm" })
    ).toBeVisible()
    act(() => events.onError({ data: 101 }))
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Chủ video này chỉ cho xem trên YouTube."
    )
  })
})
