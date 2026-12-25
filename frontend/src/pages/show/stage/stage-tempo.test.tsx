import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import type { HeardClick, Pace } from "@/lib/metronome"
import { savedLineup, type SavedLineup } from "@/lib/stage-memory"
import type { OrderSong } from "@/pages/show/setlist/running-order"
import { Stage } from "@/pages/show/stage/stage"

let counts: { pace: Pace; audible: boolean; on: boolean }[]

vi.mock("@/lib/metronome", async (original) => ({
  ...(await original<object>()),
  startMetronome: (
    pace: Pace,
    { audible }: { audible: boolean; onClick: (click: HeardClick) => void }
  ) => {
    const count = { pace, audible, on: true }
    counts.push(count)
    return {
      changePace() {},
      changeSound() {},
      stop: () => (count.on = false),
    }
  },
}))

beforeEach(() => {
  counts = []
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

const song = (number: number, changes: Partial<OrderSong> = {}): OrderSong => ({
  id: `s${number}`,
  number,
  title: `Song ${number}`,
  artist: "",
  cover: { ink: "jade", motif: "moon" },
  tone: "D",
  toneChange: null,
  tempo: 92,
  meter: "4/4",
  durationSec: null,
  notes: "",
  chartUrl: null,
  parts: [],
  ...changes,
})
const lineup = (songs: OrderSong[]): SavedLineup => ({
  savedAt: 1,
  showName: "Tình Ca",
  memberId: null,
  order: [{ id: "a", name: "Mở màn", songs }],
})
const open = (saved: SavedLineup) =>
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Stage spaceId="s" lineup={saved} savedAt={null} />
      </MemoryRouter>
    </Provider>
  )
const mark = () => screen.getByRole("button", { name: /show the beat$/ })
const touch = () => act(async () => fireEvent.click(mark()))
const running = () => counts.filter((count) => count.on)

it("shows the beat with a touch, in silence, and stops with the next", async () => {
  open(lineup([song(1), song(2)]))
  expect(mark()).toHaveTextContent(/^=92 beats per minute4\/4 time/)
  await touch()
  expect(mark()).toHaveAttribute("aria-pressed", "true")
  expect(running()).toEqual([
    { pace: { tempo: 92, meter: "4/4" }, audible: false, on: true },
  ])
  expect(screen.getByText("Metronome on, 92")).toBeInTheDocument()
  await touch()
  expect(running()).toEqual([])
  expect(screen.getByText("Song 1", { selector: "h1" })).toBeInTheDocument()
})

it("stops when the page turns", async () => {
  open(lineup([song(1), song(2, { tempo: 120 })]))
  await touch()
  act(() => void fireEvent.keyDown(window, { key: "PageDown" }))
  expect(running()).toEqual([])
  expect(screen.getByText("Song 2", { selector: "h1" })).toBeInTheDocument()
  screen
    .getAllByRole("button", { name: /show the beat$/ })
    .forEach((button) =>
      expect(button).toHaveAttribute("aria-pressed", "false")
    )
})

it("turns the page with a swipe that begins on the tempo, and does not start the beat", async () => {
  open(lineup([song(1), song(2)]))
  const at = (type: string, clientX: number) =>
    fireEvent(
      mark(),
      new MouseEvent(type, { bubbles: true, clientX, button: 0 })
    )
  act(() => {
    at("pointerdown", 300)
    at("pointerup", 200)
  })
  expect(screen.getByText("Song 2", { selector: "h1" })).toBeInTheDocument()
  await act(async () =>
    fireEvent.click(
      screen.getAllByRole("button", { name: /show the beat$/ })[0],
      { detail: 1 }
    )
  )
  expect(counts).toEqual([])
})

it("answers Enter also after a tap that turned no page", async () => {
  open(lineup([song(1)]))
  const sheet = screen.getByText("Song 1", { selector: "h1" })
  const tap = (type: string) =>
    fireEvent(sheet, new MouseEvent(type, { bubbles: true, button: 0 }))
  act(() => {
    tap("pointerdown")
    tap("pointerup")
  })
  await act(async () => fireEvent.click(mark(), { detail: 0 }))
  expect(mark()).toHaveAttribute("aria-pressed", "true")
})

it("lets a pedal scroll for a long note, but not for the link at the end", () => {
  open(
    lineup([
      song(1, { chartUrl: "https://docs.google.com/x", notes: "Slow end" }),
      song(2),
    ])
  )
  const sheet = document.querySelector<HTMLElement>("[data-stage-scroll]")!
  const link = sheet.querySelector("a")!
  const scrollBy = vi.fn()
  sheet.scrollBy = scrollBy
  const size = (element: HTMLElement, name: string, value: number) =>
    Object.defineProperty(element, name, { value, configurable: true })
  size(sheet, "clientHeight", 500)
  size(link, "offsetHeight", 60)
  const press = () =>
    act(() => void fireEvent.keyDown(window, { key: "ArrowDown" }))
  size(sheet, "scrollHeight", 700)
  press()
  expect(scrollBy).toHaveBeenCalledTimes(1)
  size(sheet, "scrollHeight", 570)
  press()
  expect(scrollBy).toHaveBeenCalledTimes(1)
  expect(screen.getByText("Song 2", { selector: "h1" })).toBeInTheDocument()
})

it("opens a copy that was saved before songs had a tempo", () => {
  const old: Partial<OrderSong> = song(1)
  delete old.tempo
  delete old.meter
  window.localStorage.setItem(
    "Lossify.stage.lineup.v1.s",
    JSON.stringify(lineup([old as OrderSong]))
  )
  open(savedLineup("s")!)
  expect(screen.getByText("Song 1", { selector: "h1" })).toBeInTheDocument()
  expect(
    screen.queryByRole("button", { name: /show the beat$/ })
  ).not.toBeInTheDocument()
})

it("puts the note about the saved copy below the buttons on a phone once the clock runs beside it", () => {
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Stage spaceId="s" lineup={lineup([song(1)])} savedAt={1} />
      </MemoryRouter>
    </Provider>
  )
  const note = screen.getByText(/^Saved copy from/)
  expect(note).not.toHaveClass("@min-3xs:@max-md:absolute")
  fireEvent.click(screen.getByRole("button", { name: "Start the clock" }))
  expect(screen.getByText(/^Saved copy from/)).toHaveClass(
    "@min-3xs:@max-md:absolute"
  )
})

it("prints a time without a tempo, which is nothing to count from", () => {
  open(lineup([song(1, { tempo: null, meter: "3/4" })]))
  expect(screen.getByText("3/4")).toBeInTheDocument()
  expect(
    screen.queryByRole("button", { name: /show the beat$/ })
  ).not.toBeInTheDocument()
})
