import { render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"

import { SteadyBox } from "@/components/shared/steady-box"

afterEach(() => vi.unstubAllGlobals())

test("a searched list stays as tall as before the first letter", () => {
  let measured = () => {}
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(heard: () => void) {
        measured = heard
      }
      observe() {}
      disconnect() {
        measured = () => {}
      }
    }
  )
  const { rerender } = render(<SteadyBox isHeld={false} role="group" />)
  const box = screen.getByRole("group")
  const isTall = (height: number) => {
    Object.defineProperty(box, "offsetHeight", {
      value: height,
      configurable: true,
    })
    measured()
  }
  isTall(300)
  rerender(<SteadyBox isHeld role="group" />)
  expect(box.style.flexBasis).toBe("300px")

  // Two names are left. That is not the height to go back to.
  isTall(90)
  rerender(<SteadyBox isHeld={false} role="group" />)
  expect(box.style.flexBasis).toBe("")
  rerender(<SteadyBox isHeld role="group" />)
  expect(box.style.flexBasis).toBe("300px")
})
