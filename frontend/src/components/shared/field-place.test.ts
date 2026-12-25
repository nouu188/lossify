import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { offsetFrom, placeCalendar } from "@/components/shared/field-place"

let scrolled: number
beforeEach(() => {
  scrolled = 0
  vi.stubGlobal("innerHeight", 800)
})
afterEach(() => {
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})

/** A field 40 px high at `top`, 20 px below the beginning of its label, in a box that can be scrolled or not. */
function field(top: number, isScrollable = false) {
  document.body.innerHTML = `<div style="${isScrollable ? "overflow-y: auto" : "position: fixed"}"><label for="date">Show date</label><input id="date" /></div>`
  const [box, label, input] = ["div", "label", "input"].map((name) =>
    document.querySelector<HTMLElement>(name)!
  )
  const at = (y: number, height: number) => () => new DOMRect(0, y, 200, height)
  box.getBoundingClientRect = at(100, 600)
  label.getBoundingClientRect = () => at(top - 20 - scrolled, 16)()
  input.getBoundingClientRect = () => at(top - scrolled, 40)()
  if (isScrollable)
    Object.defineProperty(box, "scrollHeight", { value: box.clientHeight + 1 })
  box.scrollBy = ((by: ScrollToOptions) => {
    scrolled += by.top!
  }) as typeof box.scrollBy
  return input as HTMLInputElement
}

it("opens under the field, and above its label where there is no room below", () => {
  expect(placeCalendar(field(200), false, false)).toEqual({
    side: "bottom",
    sideOffset: 4,
  })
  expect(placeCalendar(field(600), false, false)).toEqual({
    side: "top",
    sideOffset: 24,
  })
  expect(scrolled).toBe(0)
})

it("brings the field up when six weeks fit on neither side, and keeps its label in sight", () => {
  vi.stubGlobal("innerHeight", 500)
  expect(placeCalendar(field(250, true), false, false).side).toBe("bottom")
  // As far as it needs: 296 px for the calendar and 9 px around it, of the 210 px below.
  expect(scrolled).toBe(95)
  scrolled = 0
  expect(placeCalendar(field(250.3, true), false, false).side).toBe("bottom")
  expect(scrolled).toBe(96)
  scrolled = 0
  vi.stubGlobal("innerHeight", 300)
  placeCalendar(field(250, true), false, false)
  expect(scrolled).toBe(118)
})

it("lies over the field on a small phone, and says its name", () => {
  vi.stubGlobal("innerHeight", 500)
  const place = placeCalendar(field(250), true, false)
  expect(place).toMatchObject({ side: "bottom", over: "Show date" })
  // Within the screen, and over the whole label.
  expect(290 + place.sideOffset).toBeGreaterThanOrEqual(5)
  expect(290 + place.sideOffset).toBeLessThan(230)
})

it("does without a field that is gone", () => {
  expect(offsetFrom(null, "top")).toBe(4)
})
