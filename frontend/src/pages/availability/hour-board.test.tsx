import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { ComponentProps } from "react"
import { Provider } from "react-redux"
import { afterEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { FREE_HOURS } from "@/contracts/constants"
import { rowsOf, weeksAhead } from "@/lib/hour-rows"
import { type BoardCell, HourBoard } from "@/pages/availability/hour-board"

afterEach(cleanup)

const TZ = "Asia/Ho_Chi_Minh"
/** Monday 28 December, 06:30 */
const NOW = Date.parse("2026-12-27T23:30Z")
const { days } = weeksAhead(FREE_HOURS, TZ, NOW)[0]

function show(props: Partial<ComponentProps<typeof HourBoard>> = {}) {
  const onMark = vi.fn<(cells: BoardCell[], on: boolean) => void>()
  render(
    <Provider store={store}>
      <HourBoard
        aria-labelledby="x"
        aria-describedby="x"
        rows={rowsOf([], days, FREE_HOURS, TZ)}
        days={days}
        slots={[]}
        now={NOW}
        timeZone={TZ}
        isReady
        corner={null}
        onMark={onMark}
        onDay={() => {}}
        {...props}
      />
    </Provider>
  )
  return onMark
}
const cell = (name: string) => screen.getByRole("button", { name })
const said = ({ mock }: ReturnType<typeof show>) =>
  mock.calls.map(([cells, on]) => [
    on,
    ...cells.map(({ ymd, row }) => `${ymd.slice(8)} ${row.from}–${row.to}`),
  ])
const FROM = "Mon 28 Dec, 14:00–15:00"
const TO = "Wed 30 Dec, 14:00–15:00"
/** Each step is how far the finger is from where it began. */
function finger(steps: [number, number][], over = cell(TO)) {
  document.elementFromPoint = () => over
  const touch = { button: 0, pointerId: 7, pointerType: "touch" }
  fireEvent.pointerDown(cell(FROM), { ...touch, clientX: 100, clientY: 300 })
  for (const [x, y] of steps)
    fireEvent.pointerMove(over, {
      ...touch,
      clientX: 100 + x,
      clientY: 300 + y,
    })
  const [x, y] = steps.at(-1)!
  return () =>
    fireEvent.pointerUp(over, { ...touch, clientX: 100 + x, clientY: 300 + y })
}

it("shows a stroke of a finger while it goes sideways, and saves it once at its end", () => {
  const onMark = show()
  const lift = finger([
    [20, 1],
    [80, 2],
  ])
  expect(cell(TO)).toHaveAttribute("aria-pressed", "true")
  expect(onMark).not.toHaveBeenCalled()
  lift()
  expect(said(onMark)).toEqual([[true, "28 14–15", "29 14–15", "30 14–15"]])
})

it("leaves a finger that goes up or down to the page", () => {
  const onMark = show()
  finger([
    [2, -20],
    [4, -120],
  ])()
  expect(onMark).not.toHaveBeenCalled()
  expect(cell(TO)).toHaveAttribute("aria-pressed", "false")
})

it("drops the stroke when a second finger comes: they are enlarging the page", () => {
  const onMark = show()
  const lift = finger([
    [20, 1],
    [80, 2],
  ])
  fireEvent.pointerDown(document.body, { pointerId: 8, pointerType: "touch" })
  lift()
  expect(cell(TO)).toHaveAttribute("aria-pressed", "false")
  expect(onMark).not.toHaveBeenCalled()
})

it("takes the keyboard at its word right after a stroke", () => {
  const onMark = show()
  finger([
    [20, 1],
    [80, 2],
  ])()
  // A click without a count comes from Space or Enter.
  fireEvent.click(cell("Fri 1 Jan, 09:00–10:00"), { detail: 0 })
  expect(said(onMark)[1]).toEqual([true, "01 9–10"])
})

it("stands there without anything to press until it is loaded", () => {
  show({ isReady: false })
  expect(screen.getByRole("grid")).toHaveAttribute("aria-busy", "true")
  expect(screen.getAllByRole("gridcell")).toHaveLength(19 * 7)
  expect(screen.queryByRole("button")).toBeNull()
})
