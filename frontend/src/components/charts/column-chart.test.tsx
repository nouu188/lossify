import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { ColumnChart } from "@/components/charts/column-chart"

afterEach(cleanup)

const column = (name: string, coming: number, silent: number) => ({
  key: name,
  name,
  tick: "1",
  group: "",
  values: [coming, silent],
})
const columns = [
  column("One", 5, 1),
  column("Two", 0, 0),
  column("Three", 7, 2),
]

function draw() {
  render(
    <ColumnChart
      label="Answers"
      columns={columns}
      series={[
        { tone: "yes", label: "coming" },
        { tone: "none", label: "no answer" },
      ]}
      atRest="All together"
      sentence={(i) => `Week ${columns[i].name}`}
    />
  )
}
/** The words above the chart, as they are seen. */
const readout = () =>
  [
    screen.queryByText(/^(All together|Week \w+)$/)?.textContent,
    ...screen.getAllByRole("listitem").map((item) => item.textContent),
  ].join(", ")
const bar = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`Week ${name}:`) })

it("adds everything up at rest", () => {
  draw()
  expect(readout()).toBe("All together, 12 coming, 3 no answer")
})

it("is one tab stop, enters at the newest column and moves with the keys", () => {
  draw()
  expect(screen.getAllByRole("button").map((b) => b.tabIndex)).toEqual([
    -1, -1, 0,
  ])
  bar("Three").focus()
  fireEvent.keyDown(bar("Three"), { key: "ArrowLeft" })
  expect(bar("Two")).toHaveFocus()
  expect(readout()).toBe("Week Two, 0 coming, 0 no answer")
  fireEvent.keyDown(bar("Two"), { key: "Home" })
  expect(bar("One")).toHaveFocus()
  // Nothing before the first one: stay there.
  fireEvent.keyDown(bar("One"), { key: "ArrowLeft" })
  expect(bar("One")).toHaveFocus()
  expect(bar("One").tabIndex).toBe(0)
  fireEvent.blur(bar("One"))
  expect(readout()).toBe("All together, 12 coming, 3 no answer")
})

it("shows the same when somebody points at a column or taps it", () => {
  draw()
  fireEvent.pointerMove(bar("One"), { pointerType: "mouse" })
  expect(readout()).toBe("Week One, 5 coming, 1 no answer")
  fireEvent.pointerLeave(screen.getByRole("group"))
  expect(readout()).toBe("All together, 12 coming, 3 no answer")
  fireEvent.click(bar("Three"))
  expect(readout()).toBe("Week Three, 7 coming, 2 no answer")
})

it("follows whoever acted last, the pointer or the keyboard", () => {
  draw()
  fireEvent.pointerMove(bar("One"), { pointerType: "mouse" })
  fireEvent.focus(bar("Three"))
  expect(readout()).toBe("Week Three, 7 coming, 2 no answer")
  fireEvent.pointerMove(bar("One"), { pointerType: "mouse" })
  expect(readout()).toBe("Week One, 5 coming, 1 no answer")
})

it("draws every part as high as its number, on one scale", () => {
  draw()
  const heights = (name: string) => {
    const drawn = bar(name).querySelector<HTMLElement>("[data-column]")!
    return [...drawn.children].map(
      (part) =>
        (parseFloat(drawn.style.height) *
          parseFloat((part as HTMLElement).style.flexBasis)) /
        100
    )
  }
  // The axis ends at 10, 9 is the most.
  const [coming, silent] = heights("Three")
  expect(coming).toBeCloseTo((7 / 10) * 100, 5)
  expect(silent).toBeCloseTo((2 / 10) * 100, 5)
  const [few, one] = heights("One")
  expect(few).toBeCloseTo((5 / 10) * 100, 5)
  expect(one).toBeCloseTo((1 / 10) * 100, 5)
})

it("tells a screen reader the numbers of a column", () => {
  draw()
  expect(
    screen.getByRole("button", { name: "Week One: 5 coming, 1 no answer" })
  ).toBeInTheDocument()
})
