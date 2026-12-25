import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { PageState } from "@/components/states/page-state"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it("blames Lossify only while the device has a connection", () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true)
  const { rerender } = render(<PageState kind="unavailable" />)
  expect(screen.getByRole("heading")).toHaveTextContent(
    "Couldn't reach Lossify"
  )
  online.mockReturnValue(false)
  rerender(<PageState kind="unavailable" className="again" />)
  expect(screen.getByRole("heading")).toHaveTextContent(
    "This page needs a connection"
  )
})

it("says that it opens by itself, and asks again once there is a connection", () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  const onRetry = vi.fn()
  render(<PageState kind="unavailable" onRetry={onRetry} />)
  expect(
    screen.getByText(/The page will open once you're connected again/)
  ).toBeVisible()
  online.mockReturnValue(true)
  fireEvent(window, new Event("online"))
  expect(onRetry).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(onRetry).toHaveBeenCalledTimes(2)
  cleanup()
  fireEvent(window, new Event("online"))
  expect(onRetry).toHaveBeenCalledTimes(2)
})

it("names itself in the tab of the browser", () => {
  render(<PageState kind="forbidden" />)
  expect(document.title).toBe("You can't open this · Lossify")
})
