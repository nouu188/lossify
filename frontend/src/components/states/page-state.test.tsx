import { cleanup, render, screen } from "@testing-library/react"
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
