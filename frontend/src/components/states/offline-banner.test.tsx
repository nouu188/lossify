import { act, cleanup, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { OfflineBanner } from "@/components/states/offline-banner"
import { onlineChanged } from "@/features/app-state/app-state-slice"

const says = () => screen.queryByRole("status")?.textContent ?? null
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const connect = (is: boolean) =>
  act(() => void store.dispatch(onlineChanged(is)))

beforeEach(() => {
  vi.useFakeTimers()
  render(
    <Provider store={store}>
      <OfflineBanner hasNav />
    </Provider>
  )
})
afterEach(() => {
  connect(true)
  cleanup()
  vi.useRealTimers()
})

it("says nothing of a short loss, however often", async () => {
  for (let i = 0; i < 3; i++) {
    connect(false)
    await wait(700)
    connect(true)
    await wait(700)
    expect(says()).toBeNull()
  }
})

it("goes from one sentence to the other without a gap", async () => {
  connect(false)
  await wait(2100)
  expect(says()).toMatch(/offline/)
  connect(true)
  expect(says()).toMatch(/offline/)
  await wait(1)
  expect(says()).toMatch(/Back online/)
  await wait(3000)
  expect(says()).toBeNull()
})
