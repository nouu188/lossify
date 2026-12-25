import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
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

type Props = Partial<ComponentProps<typeof HourBoard>>
let update: (props: Props) => void
function show(first: Props = {}) {
  const onMark = vi.fn<(cells: BoardCell[], on: boolean) => void>()
  const board = (props: Props) => (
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
        onHalves={() => {}}
        {...props}
      />
    </Provider>
  )
  const { rerender } = render(board(first))
  update = (props) => rerender(board(props))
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
function finger(
  steps: [number, number][],
  { from = FROM, over = cell(TO), pointerType = "touch" } = {}
) {
  document.elementFromPoint = () => over
  const touch = { button: 0, pointerId: 7, pointerType }
  fireEvent.pointerDown(cell(from), { ...touch, clientX: 100, clientY: 300 })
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

it("marks nothing when a stroke begins on an hour at the left, and passes over it", () => {
  const onMark = show()
  const sideways: [number, number][] = [
    [20, 1],
    [80, 2],
  ]
  for (const pointerType of ["touch", "mouse"])
    finger(sideways, { from: "14–15, half hours", pointerType })()
  expect(onMark).not.toHaveBeenCalled()
  // Over the hour the block stays as it was.
  finger(sideways, { over: cell("16–17, half hours"), pointerType: "mouse" })()
  expect(onMark).not.toHaveBeenCalled()
})

it("marks a block over halves and hours with a mouse, and with Shift", () => {
  const onMark = show({ rows: rowsOf([], days, FREE_HOURS, TZ, [14]) })
  const half = "Mon 28 Dec, 14:30–15:00"
  finger([[80, 40]], {
    from: half,
    over: cell("Tue 29 Dec, 15:00–16:00"),
    pointerType: "mouse",
  })()
  const block = ["28 14.5–15", "29 14.5–15", "28 15–16", "29 15–16"]
  expect(said(onMark)).toEqual([[true, ...block]])
  act(() => cell(half).focus())
  for (const key of ["ArrowRight", "ArrowDown"])
    fireEvent.keyDown(document.activeElement!, { key, shiftKey: true })
  fireEvent.keyUp(document.activeElement!, { key: "Shift" })
  expect(said(onMark)[1]).toEqual([true, ...block])
})

it("keeps the hours of a stroke when a row comes in above them meanwhile", () => {
  const onMark = show()
  const more = { rows: rowsOf([], days, FREE_HOURS, TZ, [9]) }
  const lift = finger([[80, 2]])
  update(more)
  expect(screen.getAllByRole("gridcell")).toHaveLength(19 * 7)
  lift()
  act(() => cell(FROM).focus())
  fireEvent.keyDown(cell(FROM), { key: "ArrowRight", shiftKey: true })
  update({ rows: rowsOf([], days, FREE_HOURS, TZ, [9, 10]) })
  fireEvent.keyUp(document.activeElement!, { key: "Shift" })
  expect(said(onMark)).toEqual([
    [true, "28 14–15", "29 14–15", "30 14–15"],
    [true, "28 14–15", "29 14–15"],
  ])
  // It is there as soon as the stroke has ended.
  expect(screen.getAllByRole("gridcell")).toHaveLength(21 * 7)
})

it("takes noon along in a stroke over the parts of the day, also when it is open", () => {
  const onMark = show({ rows: rowsOf([], days, FREE_HOURS, TZ, [12]) })
  finger([[1, 200]], {
    from: "Mon 28 Dec, morning, 07:00–12:00",
    over: cell("Mon 28 Dec, afternoon, 13:00–18:00"),
    pointerType: "mouse",
  })()
  expect(said(onMark)).toEqual([
    [true, "28 7–12", "28 12–12.5", "28 12.5–13", "28 13–18"],
  ])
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
