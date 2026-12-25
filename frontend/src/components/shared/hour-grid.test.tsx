import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { type ComponentProps, useState } from "react"
import { Provider } from "react-redux"
import { afterEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { HourCell, HourGrid } from "@/components/shared/hour-grid"
import { spotOf } from "@/components/shared/hour-spot"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { type HourRow, hoursOf, rowsOf } from "@/lib/hour-rows"

afterEach(cleanup)

const TZ = "Asia/Ho_Chi_Minh"
const HOURS = { from: 7, to: 22 }
const DAYS = [
  "2026-12-28",
  "2026-12-29",
  "2026-12-30",
  "2026-12-31",
  "2027-01-01",
  "2027-01-02",
  "2027-01-03",
]
/** Wednesday, in the evening: the hours before 18:00 are over. */
const TODAY = DAYS[2]
const BOARD = rowsOf([], DAYS, HOURS, TZ)
const PLAIN = hoursOf([], DAYS, HOURS, TZ)
const isAhead = (row: HourRow, ymd: string) =>
  ymd > TODAY || (ymd === TODAY && row.to > 18)

function Grid({
  rows = BOARD,
  days = DAYS,
  ...props
}: Partial<ComponentProps<typeof HourGrid>>) {
  return (
    <Provider store={store}>
      <HourGrid
        aria-label="Week"
        rows={rows}
        days={days}
        today={TODAY}
        hourLabel="Hour"
        partNames={{ all: "All day", evening: "Evening" }}
        isOpen={({ row, col }) => isAhead(rows[row - 1], days[col])}
        {...props}
      >
        {(cell) => (
          <HourCell
            cell={cell}
            aria-label={`${cell.ymd} ${cell.row.kind} ${cell.row.from}`}
          />
        )}
      </HourGrid>
    </Provider>
  )
}

const cell = (name: string) => screen.getByRole("button", { name })
const focused = () => document.activeElement?.getAttribute("aria-label")
const tabStops = () =>
  screen
    .getAllByRole("button")
    .filter((button) => button.tabIndex === 0)
    .map((button) => button.getAttribute("aria-label"))
const key = (name: string, shiftKey = false) =>
  fireEvent.keyDown(document.activeElement!, { key: name, shiftKey })
/** Where the keyboard is after each of them. */
const press = (...names: string[]) =>
  names.map((name) => {
    key(name)
    return focused()
  })
const focus = (name: string) => act(() => cell(name).focus())

describe("the frame", () => {
  it("names its rows and days", () => {
    render(<Grid />)
    const grid = screen.getByRole("grid", { name: "Week" })
    expect(within(grid).getAllByRole("row")).toHaveLength(BOARD.length + 1)
    expect(within(grid).getAllByRole("columnheader")).toHaveLength(8)
    expect(screen.getByRole("columnheader", { name: "Hour" })).toBeVisible()
    expect(
      screen.getByRole("rowheader", { name: "Evening 18–22" })
    ).toBeVisible()
    expect(screen.getByRole("rowheader", { name: "18–19" })).toBeVisible()
    expect(within(grid).getAllByRole("gridcell")).toHaveLength(BOARD.length * 7)
  })

  it("has buttons only for what is ahead", () => {
    const onDay = vi.fn()
    render(<Grid onDay={onDay} />)
    expect(
      screen.queryByRole("button", { name: `${TODAY} hour 17` })
    ).not.toBeInTheDocument()
    expect(cell(`${TODAY} hour 18`)).toBeVisible()
    const days = screen
      .getAllByRole("button")
      .filter((button) => button.dataset.spot?.startsWith("0-"))
    expect(days.map((day) => day.dataset.spot)).toEqual([
      "0-2",
      "0-3",
      "0-4",
      "0-5",
      "0-6",
    ])
    fireEvent.click(days[1])
    expect(onDay).toHaveBeenCalledExactlyOnceWith(DAYS[3])
  })

  it("has no buttons for days that nobody asked for", () => {
    render(<Grid />)
    const spots = screen.getAllByRole("button").map((b) => b.dataset.spot)
    expect(spots.filter((spot) => spot?.startsWith("0-"))).toEqual([])
  })

  it("tells the place of what is pressed", () => {
    render(<Grid />)
    expect(spotOf(cell(`${TODAY} part 18`))).toEqual({ row: 15, col: 2 })
    const hour = document.createElement("button")
    hour.dataset.spot = "16--1"
    expect(spotOf(hour)).toEqual({ row: 16, col: -1 })
    expect(spotOf(screen.getByRole("grid"))).toBeNull()
    expect(spotOf(null)).toBeNull()
  })
})

describe("the keys", () => {
  it("are those of a grid", () => {
    render(<Grid />)
    focus(`${DAYS[4]} hour 9`)
    expect(press("ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft")).toEqual([
      `${DAYS[4]} hour 10`,
      `${DAYS[5]} hour 10`,
      `${DAYS[5]} hour 9`,
      `${DAYS[4]} hour 9`,
    ])
    expect(press("End", "ArrowRight", "Home", "ArrowLeft")).toEqual([
      `${DAYS[6]} hour 9`,
      `${DAYS[6]} hour 9`,
      // The first one that is not over.
      `${DAYS[3]} hour 9`,
      `${DAYS[3]} hour 9`,
    ])
  })

  it("go from one part of the day to the next with Page Up and Page Down", () => {
    render(<Grid onDay={vi.fn()} />)
    focus(`${DAYS[4]} hour 9`)
    expect(press("PageDown", "PageDown", "PageDown", "PageDown")).toEqual([
      `${DAYS[4]} part 12`,
      `${DAYS[4]} part 13`,
      `${DAYS[4]} part 18`,
      `${DAYS[4]} part 18`,
    ])
    press("PageUp", "PageUp", "PageUp", "PageUp", "PageUp")
    expect(document.activeElement).toHaveAttribute("data-spot", "0-4")
  })

  it("do so without headings too", () => {
    render(<Grid rows={PLAIN} />)
    focus(`${DAYS[4]} hour 9`)
    expect(press("PageDown", "PageDown", "PageDown", "PageUp")).toEqual([
      `${DAYS[4]} hour 12`,
      `${DAYS[4]} hour 13`,
      `${DAYS[4]} hour 18`,
      `${DAYS[4]} hour 13`,
    ])
  })

  it("leave all others to the page", () => {
    render(<Grid />)
    const from = cell(`${DAYS[4]} hour 9`)
    from.focus()
    // fireEvent answers false when somebody has prevented the default.
    expect(fireEvent.keyDown(from, { key: "a" })).toBe(true)
    expect(fireEvent.keyDown(from, { key: "Tab" })).toBe(true)
    expect(fireEvent.keyDown(from, { key: "ArrowDown" })).toBe(false)
  })
})

describe("the hour at the left", () => {
  const onHalves = vi.fn()
  function Halves({ week = DAYS, headings = true, open: first = [17] }) {
    const [open, setOpen] = useState<number[]>(first)
    return (
      <Grid
        rows={(headings ? rowsOf : hoursOf)([], week, HOURS, TZ, open)}
        days={week}
        partNames={headings ? { noon: "Noon", evening: "Evening" } : undefined}
        onDay={vi.fn()}
        onHalves={(hour) => {
          onHalves(hour)
          setOpen(open.includes(hour) ? [] : [hour])
        }}
      />
    )
  }
  const names = () =>
    screen.getAllByRole("rowheader").map((row) => row.textContent.trim())
  afterEach(() => onHalves.mockClear())

  it("is only a button where somebody asks for halves", () => {
    render(<Grid />)
    expect(
      within(screen.getByRole("rowheader", { name: "18–19" })).queryByRole(
        "button"
      )
    ).toBeNull()
  })

  it("opens its halves with one press and closes them with another", () => {
    render(<Halves open={[]} />)
    const hour = cell("17–18, half hours")
    expect(hour).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(hour)
    expect(names()).toEqual(expect.arrayContaining(["17–17:30", "17:30–18"]))
    expect(names()).not.toContain("17–18")
    // It is the same element, and so are the cells beside it: a finger or the keyboard stays where it was.
    expect(cell("17–17:30, half hours")).toBe(hour)
    expect(hour).toHaveAttribute("aria-expanded", "true")
    fireEvent.click(cell("17:30–18, half hours"))
    expect(names()).toContain("17–18")
    expect(onHalves.mock.calls).toEqual([[17], [17]])
  })

  it("grows and shrinks from the height it had, also at noon, which is higher than an hour", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    // What jsdom does not measure: 34 px for a part of the day, 26 for an hour.
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        return this.outerHTML.includes("h-(--part)") ? 34 : 26
      }
    )
    const started: string[] = []
    Element.prototype.animate = function (
      this: Element,
      [{ height }]: Keyframe[]
    ) {
      if (this.matches('[role="gridcell"]')) started.push(String(height))
      return {} as Animation
    } as Element["animate"]
    render(<Halves open={[]} />)
    fireEvent.click(cell("Noon 12–13, half hours"))
    // The upper half took 26 of the 34 px at once.
    expect(new Set(started.splice(0))).toEqual(new Set(["8px"]))
    fireEvent.click(cell("12:30–13, half hours"))
    expect(new Set(started.splice(0))).toEqual(new Set(["52px"]))
    fireEvent.click(cell("17–18, half hours"))
    expect(new Set(started)).toEqual(new Set(["0px"]))
    delete (Element.prototype as Partial<Element>).animate
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("does not lend its name to the cells of its row", () => {
    render(<Halves />)
    expect(screen.getByRole("rowheader", { name: "17–17:30" })).toBeVisible()
    expect(
      screen.getByRole("rowheader", { name: "Evening 18–22" })
    ).toBeVisible()
  })

  it("is a button as long as a day in its row can be pressed", () => {
    const over = DAYS.map((_, i) => `2026-12-${21 + i}`)
    render(<Halves week={over} />)
    expect(screen.queryByRole("button", { name: /half hours$/ })).toBeNull()
  })

  it("is left of the first day for the keys, and Home leads to it", () => {
    render(<Halves />)
    focus(`${DAYS[5]} hour 18`)
    expect(press("Home", "ArrowLeft", "ArrowRight", "ArrowLeft")).toEqual([
      "18–19, half hours",
      "18–19, half hours",
      `${TODAY} hour 18`,
      "18–19, half hours",
    ])
    expect(tabStops()).toEqual(["18–19, half hours"])
    // The headings and the days have nothing there.
    expect(press("ArrowUp", "ArrowUp", "PageDown", "PageUp")).toEqual([
      "17:30–18, half hours",
      "17–17:30, half hours",
      "18–19, half hours",
      "13–14, half hours",
    ])
    expect(press("PageUp", "PageUp", "PageUp", "End")).toEqual([
      "Noon 12–13, half hours",
      "7–8, half hours",
      "7–8, half hours",
      `${DAYS[6]} hour 7`,
    ])
  })

  it("has the parts of the day for the keys without headings too, and noon as one when it is open", () => {
    render(<Halves headings={false} open={[12]} />)
    act(() => cell("9–10, half hours").focus())
    expect(press("PageDown", "PageDown", "PageDown")).toEqual([
      "12–12:30, half hours",
      "13–14, half hours",
      "18–19, half hours",
    ])
  })

  it("keeps the keyboard at the hour when it is closed from its lower half", () => {
    render(<Halves />)
    const lower = cell("17:30–18, half hours")
    act(() => lower.focus())
    fireEvent.click(lower)
    expect(focused()).toBe("17–18, half hours")
    expect(tabStops()).toEqual(["17–18, half hours"])
  })

  it("stays the place of the keyboard in another week", () => {
    const next = DAYS.map((_, i) => `2027-01-${String(4 + i).padStart(2, "0")}`)
    const { rerender } = render(<Halves />)
    act(() => cell("17:30–18, half hours").focus())
    rerender(<Halves week={next} />)
    expect(tabStops()).toEqual(["17:30–18, half hours"])
  })
})

describe("the one tab stop", () => {
  it("is the first open cell at first, then where it was last", () => {
    render(<Grid onDay={vi.fn()} />)
    expect(tabStops()).toEqual([`${TODAY} all 7`])
    focus(`${DAYS[4]} hour 9`)
    press("ArrowDown")
    expect(tabStops()).toEqual([`${DAYS[4]} hour 10`])
  })

  it("is where the page says, until somebody is inside", () => {
    const begin = { ymd: DAYS[5], hour: 18 }
    const { rerender } = render(<Grid rows={PLAIN} begin={begin} />)
    expect(tabStops()).toEqual([`${DAYS[5]} hour 18`])
    focus(`${DAYS[5]} hour 18`)
    press("ArrowUp")
    expect(tabStops()).toEqual([`${DAYS[5]} hour 17`])
    // Another time is chosen while the keyboard is in here: it stays with the keyboard.
    rerender(<Grid rows={PLAIN} begin={{ ymd: DAYS[4], hour: 9 }} />)
    expect(tabStops()).toEqual([`${DAYS[5]} hour 17`])
    fireEvent.blur(document.activeElement!)
    expect(tabStops()).toEqual([`${DAYS[4]} hour 9`])
  })

  it("is the half that the page says, or its hour while that is closed", () => {
    const begin = { ymd: DAYS[5], hour: 17.5 }
    const { rerender } = render(<Grid rows={PLAIN} begin={begin} />)
    expect(tabStops()).toEqual([`${DAYS[5]} hour 17`])
    rerender(<Grid rows={hoursOf([], DAYS, HOURS, TZ, [17])} begin={begin} />)
    expect(tabStops()).toEqual([`${DAYS[5]} hour 17.5`])
  })

  it("stays with its hour when a row comes in above, and moves on when its day is gone", () => {
    const early = {
      start: Date.parse("2026-12-31T22:00Z"),
      end: Date.parse("2026-12-31T23:00Z"),
    }
    const { rerender } = render(<Grid />)
    focus(`${DAYS[4]} hour 9`)
    rerender(<Grid rows={rowsOf([early], DAYS, HOURS, TZ)} />)
    expect(cell(`${DAYS[4]} hour 5`)).toBeVisible()
    expect(tabStops()).toEqual([`${DAYS[4]} hour 9`])

    const next = DAYS.map((_, i) => `2027-01-${String(4 + i).padStart(2, "0")}`)
    rerender(<Grid days={next} />)
    expect(tabStops()).toEqual([`${next[0]} all 7`])
  })
})

describe("Shift with an arrow", () => {
  const stretch = () => ({ show: vi.fn(), save: vi.fn(), drop: vi.fn() })
  const at = (row: number, col: number) => ({ row, col })
  const down = (name: string) => key(name, true)
  const up = () => fireEvent.keyUp(document.activeElement!, { key: "Shift" })

  it("shows each step, and saves once when Shift is let go", () => {
    const marks = stretch()
    render(<Grid stretch={marks} />)
    focus(`${DAYS[4]} hour 18`)
    for (let i = 0; i < 3; i++) down("ArrowDown")
    down("ArrowUp")
    expect(marks.show.mock.calls).toEqual([
      [at(16, 4), at(17, 4)],
      [at(16, 4), at(18, 4)],
      [at(16, 4), at(19, 4)],
      [at(16, 4), at(18, 4)],
    ])
    expect(marks.save).not.toHaveBeenCalled()
    up()
    expect(marks.save).toHaveBeenCalledExactlyOnceWith(at(16, 4), at(18, 4))
    up()
    expect(marks.save).toHaveBeenCalledOnce()
    expect(focused()).toBe(`${DAYS[4]} hour 20`)
  })

  it("stays with what it began on", () => {
    const marks = stretch()
    render(<Grid stretch={marks} onDay={vi.fn()} />)
    focus(`${DAYS[4]} part 18`)
    down("ArrowRight")
    down("ArrowUp")
    expect(focused()).toBe(`${DAYS[5]} part 13`)
    up()
    // Hours pass over the headings, and noon is an hour.
    focus(`${DAYS[4]} hour 11`)
    down("ArrowDown")
    expect(focused()).toBe(`${DAYS[4]} part 12`)
    down("ArrowDown")
    expect(focused()).toBe(`${DAYS[4]} hour 13`)
    up()
    // Never up to the days.
    focus(`${DAYS[4]} all 7`)
    down("ArrowUp")
    expect(focused()).toBe(`${DAYS[4]} all 7`)
  })

  it("goes on from one part of the day to the next past noon, open or not", () => {
    const steps = (rows: HourRow[], to: number) => {
      const marks = stretch()
      render(<Grid rows={rows} stretch={marks} />)
      focus(`${DAYS[4]} part 7`)
      for (let i = 0; i < to; i++) down("ArrowDown")
      const at = focused()
      up()
      cleanup()
      return at
    }
    expect(steps(BOARD, 1)).toBe(`${DAYS[4]} part 12`)
    expect(steps(BOARD, 3)).toBe(`${DAYS[4]} part 18`)
    const open = rowsOf([], DAYS, HOURS, TZ, [12])
    expect(steps(open, 2)).toBe(`${DAYS[4]} hour 12.5`)
    expect(steps(open, 4)).toBe(`${DAYS[4]} part 18`)
  })

  it("never goes to the hour at the left", () => {
    const marks = stretch()
    render(<Grid stretch={marks} onHalves={vi.fn()} />)
    focus(`${TODAY} hour 18`)
    down("ArrowLeft")
    expect(focused()).toBe(`${TODAY} hour 18`)
    expect(marks.show).not.toHaveBeenCalled()
    press("ArrowLeft")
    down("ArrowDown")
    expect(focused()).toBe("19–20, half hours")
    expect(marks.show).not.toHaveBeenCalled()
  })

  it("saves when the focus leaves the grid", () => {
    const marks = stretch()
    render(<Grid stretch={marks} />)
    focus(`${DAYS[4]} hour 18`)
    down("ArrowRight")
    fireEvent.blur(document.activeElement!)
    expect(marks.save).toHaveBeenCalledExactlyOnceWith(at(16, 4), at(16, 5))
  })

  it("only moves where nothing can be marked", () => {
    render(<Grid rows={PLAIN} />)
    focus(`${DAYS[4]} hour 18`)
    down("ArrowDown")
    up()
    expect(focused()).toBe(`${DAYS[4]} hour 19`)
  })

  it("is dropped with Escape, which closes the sheet only the next time", () => {
    const marks = stretch()
    function Sheet() {
      const [isOpen, setIsOpen] = useState(true)
      return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogContent>
            <DialogTitle>Free time</DialogTitle>
            <Grid stretch={marks} />
          </DialogContent>
        </Dialog>
      )
    }
    render(<Sheet />)
    focus(`${DAYS[4]} hour 18`)
    down("ArrowDown")
    press("Escape")
    expect(marks.drop).toHaveBeenCalledOnce()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    up()
    expect(marks.save).not.toHaveBeenCalled()
    press("Escape")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
