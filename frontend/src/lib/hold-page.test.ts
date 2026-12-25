import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { holdPageBehind, scrollsInside } from "@/lib/hold-page"

const root = document.documentElement
const isHeld = () => root.hasAttribute("data-holds")

/** What jsdom does not measure. */
const sizes = (element: HTMLElement, values: Record<string, number>) => {
  for (const [name, value] of Object.entries(values))
    Object.defineProperty(element, name, { value, configurable: true })
}
const list = (scrollTop: number) => {
  const box = document.createElement("div")
  box.style.overflowY = "auto"
  sizes(box, { clientHeight: 100, scrollHeight: 300 })
  box.scrollTop = scrollTop
  const row = document.createElement("p")
  box.append(row)
  document.body.append(box)
  return row
}
const wheel = (target: Element, deltaY: number, ctrlKey = false) => {
  const event = new WheelEvent("wheel", {
    deltaY,
    ctrlKey,
    bubbles: true,
    cancelable: true,
  })
  target.dispatchEvent(event)
  return event.defaultPrevented
}

const press = (
  target: Element,
  key: string,
  held: KeyboardEventInit = {},
  isTaken = false
) => {
  const event = new KeyboardEvent("keydown", {
    key,
    ...held,
    bubbles: true,
    cancelable: true,
  })
  const wasStopped = vi.spyOn(event, "preventDefault")
  // Somebody else, a list for example, has used the key already.
  if (isTaken) Object.defineProperty(event, "defaultPrevented", { value: true })
  target.dispatchEvent(event)
  return wasStopped.mock.calls.length > 0
}

describe("the page behind a dialog", () => {
  let barWidth = 15
  beforeAll(() => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(50)
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
      () => 50 - barWidth
    )
    holdPageBehind()
  })
  afterAll(() => vi.restoreAllMocks())

  it("is held without its bar going, and only for as long as something is open", async () => {
    expect(wheel(document.body, 100)).toBe(false)
    root.style.overflowY = "hidden"
    await vi.waitFor(() => expect(isHeld()).toBe(true))
    expect(wheel(document.body, 100)).toBe(true)
    // The list in the dialog goes on, until it has no way left.
    expect(wheel(list(50), 100)).toBe(false)
    expect(wheel(list(200), 100)).toBe(true)
    // With Ctrl it enlarges the page.
    expect(wheel(document.body, 100, true)).toBe(false)
    root.style.overflowY = ""
    await vi.waitFor(() => expect(isHeld()).toBe(false))
    expect(wheel(document.body, 100)).toBe(false)
  })

  it("is held against the keys too, but leaves them to what uses them", async () => {
    // The focus is on the sheet itself, as in "Edit song".
    const sheet = document.createElement("div")
    sheet.setAttribute("data-base-ui-portal", "")
    // As a dialog of Base UI does.
    sheet.addEventListener("keydown", (event) => event.stopPropagation())
    sheet.innerHTML =
      '<button>Close</button><a href="/">Link</a><input /><textarea></textarea>'
    document.body.append(sheet)
    const [button, link, input, textarea] = sheet.children
    const keys = ["PageDown", "PageUp", "End", "Home", "ArrowDown", "ArrowUp"]
    const stopped = (target: Element) =>
      [...keys, " "].filter((key) => press(target, key))
    expect(stopped(sheet)).toEqual([])
    root.style.overflowY = "hidden"
    await vi.waitFor(() => expect(isHeld()).toBe(true))
    expect(stopped(sheet)).toEqual([...keys, " "])
    expect(stopped(link)).toEqual([...keys, " "])
    // Space presses it.
    expect(stopped(button)).toEqual(keys)
    expect(stopped(input)).toEqual([])
    expect(stopped(textarea)).toEqual([])
    // The focus is nowhere.
    expect(stopped(document.body)).toEqual([...keys, " "])
    expect(press(sheet, "a")).toBe(false)
    expect(press(sheet, "ArrowDown", {}, true)).toBe(false)
    // Back to the page before, and to another tab of the browser.
    expect(press(sheet, "ArrowLeft", { altKey: true })).toBe(false)
    expect(press(sheet, "PageDown", { ctrlKey: true })).toBe(false)
    expect(press(sheet, "End", { ctrlKey: true })).toBe(true)
    // The list in the dialog goes on, until it has no way left.
    expect(stopped(list(0))).toEqual(["PageUp", "Home", "ArrowUp"])
    expect(stopped(list(200))).toEqual(["PageDown", "End", "ArrowDown", " "])
    expect(press(list(200), " ", { shiftKey: true })).toBe(false)
    root.style.overflowY = ""
    await vi.waitFor(() => expect(isHeld()).toBe(false))
    expect(stopped(sheet)).toEqual([])
    sheet.remove()
  })

  it("is left to the browser where the bar lies over it", async () => {
    barWidth = 0
    root.style.overflowY = "hidden"
    await new Promise((done) => setTimeout(done))
    expect(isHeld()).toBe(false)
    root.style.overflowY = ""
  })
})

it("knows in which direction a list still has a way to go", () => {
  const goes = (scrollTop: number, deltaY: number) =>
    scrollsInside({ target: list(scrollTop), deltaX: 0, deltaY })
  expect(goes(0, 10)).toBe(true)
  expect(goes(0, -10)).toBe(false)
  expect(goes(200, -10)).toBe(true)
  expect(goes(200, 10)).toBe(false)
})
