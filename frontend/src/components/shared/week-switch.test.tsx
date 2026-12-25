import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { ComponentProps } from "react"
import { Provider } from "react-redux"
import { afterEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { WeekSwitch } from "@/components/shared/week-switch"
import { weeksAhead } from "@/lib/hour-rows"
import { inVietnamese } from "@/test/languages"

afterEach(cleanup)

/** Wednesday 30 December, noon */
const NOW = Date.parse("2026-12-30T05:00Z")
const WEEKS = weeksAhead({ from: 7, to: 22 }, "Asia/Ho_Chi_Minh", NOW)

const show = (props: Partial<ComponentProps<typeof WeekSwitch>> = {}) => {
  const onShow = vi.fn()
  render(
    <Provider store={store}>
      <WeekSwitch
        label="Which week?"
        weeks={WEEKS}
        shown={0}
        onShow={onShow}
        {...props}
      />
    </Provider>
  )
  return onShow
}
const names = () =>
  screen
    .getAllByRole("button")
    // Some spaces do not break.
    .map((week) => week.getAttribute("aria-label")?.replaceAll("\u00a0", " "))

it("has a week for each, with its days", () => {
  const onShow = show()
  expect(screen.getByRole("group", { name: "Which week?" })).toBeVisible()
  expect(names()).toEqual([
    "This week, 28 Dec–3 Jan",
    "Next week, 4–10 Jan",
    "In 2 weeks, 11–17 Jan",
    "In 3 weeks, 18–24 Jan",
  ])
  const [first, second] = screen.getAllByRole("button")
  expect(first).toHaveAttribute("aria-pressed", "true")
  fireEvent.click(second)
  expect(onShow).toHaveBeenCalledExactlyOnceWith(1)
  // One of them is always on show.
  fireEvent.click(first)
  expect(onShow).toHaveBeenCalledOnce()
})

it("speaks Vietnamese", () => {
  inVietnamese()
  show()
  expect(names()).toEqual([
    "Tuần này, 28/12–3/1",
    "Tuần sau, 4–10/1",
    "2 tuần nữa, 11–17/1",
    "3 tuần nữa, 18–24/1",
  ])
})

it("says what the tick means, and has the third line for all or for none", () => {
  show({
    weeks: WEEKS.map((week) => ({
      ...week,
      tick: week.n === 0 ? "filled in" : undefined,
      note: week.n === 1 ? "best 5/6" : undefined,
    })),
  })
  expect(names()[0]).toMatch(/, filled in$/)
  expect(names()[1]).toMatch(/, best 5\/6$/)
  const weeks = screen.getAllByRole("button")
  expect(weeks.map((week) => week.querySelector("svg") !== null)) //
    .toEqual([true, false, false, false])
  const lines = weeks.map((week) => week.children.length)
  expect(lines).toEqual([2, 2, 2, 2])
})
