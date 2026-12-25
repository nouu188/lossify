import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { QueryState } from "@/components/states/query-state"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const region = (hasData: boolean, hasWaited = false) => (
  <QueryState
    isLoading={!hasData}
    isError={false}
    hasData={hasData}
    what="the lineup"
    skeleton={<p>grey</p>}
    hasWaited={hasWaited}
  >
    <p>songs</p>
  </QueryState>
)

it("shows nothing for a short wait, and then the content", async () => {
  const { rerender } = render(region(false))
  await wait(390)
  expect(screen.queryByText("grey")).toBeNull()
  rerender(region(true))
  expect(screen.getByText("songs")).toBeInTheDocument()
})

it("never lets a placeholder only flash", async () => {
  const { rerender } = render(region(false))
  await wait(410)
  expect(screen.getByText("grey")).toBeInTheDocument()
  rerender(region(true))
  await wait(250)
  expect(screen.getByText("grey")).toBeInTheDocument()
  expect(screen.queryByText("songs")).toBeNull()
  await wait(60)
  expect(screen.queryByText("grey")).toBeNull()
  expect(screen.getByText("songs")).toBeInTheDocument()
})

it("shows the placeholder at once where somebody has waited already", async () => {
  const { rerender } = render(region(false, true))
  expect(screen.getByText("grey")).toBeInTheDocument()
  await wait(100)
  rerender(region(true, true))
  await wait(150)
  expect(screen.getByText("grey")).toBeInTheDocument()
  await wait(100)
  expect(screen.queryByText("grey")).toBeNull()
  expect(screen.getByText("songs")).toBeInTheDocument()
})
