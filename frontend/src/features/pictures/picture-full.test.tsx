import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { PictureFull, type FullPicture } from "@/features/pictures/picture-full"

const items: FullPicture[] = ["a", "b", "c"].map((id) => ({
  id,
  small: `/${id}-small.jpg`,
  sharp: `/${id}.jpg`,
  title: `Picture ${id}`,
  detail: null,
}))

/** Without a dock and without an entry of the history: only the list it is given. */
function open(tap: "next" | "zoom", from = 0) {
  const onClose = vi.fn()
  function Page() {
    const [at, setAt] = useState(from)
    return (
      <PictureFull
        items={items}
        at={at}
        onAt={setAt}
        onClose={onClose}
        tap={tap}
        start={<p>Start</p>}
        end={<p>End</p>}
      />
    )
  }
  render(
    <Provider store={store}>
      <Page />
    </Provider>
  )
  return onClose
}
const title = () => screen.getByRole("dialog")
const touch = (
  [x, y]: [number, number],
  [toX, toY]: [number, number],
  on = title().querySelector("img")!
) => {
  fireEvent.touchStart(on, { touches: [{ clientX: x, clientY: y }] })
  fireEvent.touchEnd(on, { changedTouches: [{ clientX: toX, clientY: toY }] })
}

beforeEach(() => {
  vi.stubGlobal("innerWidth", 390)
  Element.prototype.scrollTo ??= () => {}
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("full screen on its own", () => {
  it("knows its list, its keys and what stands at its ends", () => {
    const onClose = open("zoom")
    expect(title()).toHaveAccessibleName("Picture a")
    expect(title()).toHaveTextContent("Start")
    expect(title()).toHaveTextContent("End")
    fireEvent.keyDown(title(), { key: "ArrowRight" })
    expect(title()).toHaveAccessibleName("Picture b")
    fireEvent.keyDown(title(), { key: "ArrowLeft" })
    fireEvent.keyDown(title(), { key: "ArrowLeft" })
    expect(title()).toHaveAccessibleName("Picture a")
    fireEvent.click(screen.getByRole("button", { name: "Exit full screen" }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it("turns with a finger, and goes away downwards", () => {
    const onClose = open("zoom")
    touch([300, 400], [100, 410])
    expect(title()).toHaveAccessibleName("Picture b")
    // From the very edge the browser goes back a page.
    touch([5, 400], [250, 400])
    expect(title()).toHaveAccessibleName("Picture b")
    expect(onClose).not.toHaveBeenCalled()
    touch([200, 300], [205, 480])
    expect(onClose).toHaveBeenCalledOnce()
  })

  it("closes behind the last one where a turn means the next one", () => {
    vi.useFakeTimers()
    const onClose = open("next", 2)
    fireEvent.keyDown(title(), { key: "ArrowRight" })
    expect(title()).toHaveAccessibleName("Picture c")
    expect(onClose).toHaveBeenCalledOnce()
    cleanup()
    // Whoever taps from one to the next taps once too often: that tap is not for the page below.
    const pressed = vi.fn()
    document.body.addEventListener("click", pressed)
    fireEvent.click(document.body)
    expect(pressed).not.toHaveBeenCalled()
    vi.advanceTimersByTime(350)
    fireEvent.click(document.body)
    expect(pressed).toHaveBeenCalledOnce()
    document.body.removeEventListener("click", pressed)
    vi.useRealTimers()

    const stays = open("zoom", 2)
    fireEvent.keyDown(title(), { key: "ArrowRight" })
    expect(stays).not.toHaveBeenCalled()
  })

  it("starts every picture whole", async () => {
    open("zoom")
    for (const img of title().querySelectorAll("img")) {
      Object.defineProperty(img, "naturalWidth", { value: 1600 })
      Object.defineProperty(img, "naturalHeight", { value: 1000 })
      fireEvent.load(img)
    }
    const zoom = () => screen.getByRole("button", { name: "Zoom in" })
    await act(async () => fireEvent.click(zoom()))
    expect(zoom()).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(screen.getByRole("button", { name: "Next picture" }))
    expect(zoom()).toHaveAttribute("aria-pressed", "false")
  })
})
