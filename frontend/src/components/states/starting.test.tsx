import { act, cleanup, render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import {
  forgetServer,
  heard,
  PATIENT_MS,
  readyForChange,
  SAY_MS,
  starts,
} from "@/app/api/server-watch"
import { store } from "@/app/store"
import { FirstWait } from "@/components/states/first-wait"
import { OfflineBanner } from "@/components/states/offline-banner"
import { WaitingChange } from "@/components/states/waiting-change"
import { Toaster } from "@/components/ui/toast"

beforeEach(() => {
  vi.useFakeTimers()
  forgetServer()
  // Nobody answers, only the small file of the page comes.
  vi.stubGlobal("fetch", (url: string) =>
    url === "/favicon.svg"
      ? Promise.resolve(new Response())
      : Promise.resolve(new Response(null, { status: 502 }))
  )
})
afterEach(async () => {
  cleanup()
  forgetServer()
  await vi.advanceTimersByTimeAsync(20_000)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const wrapper = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>{children}</Provider>
)
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

it("says on the empty first screen why nothing comes, and later that it takes longer", async () => {
  render(<FirstWait />)
  // The mark is the other one.
  const note = screen.getByRole("status", { name: "" })
  act(() => starts())
  await pass(SAY_MS - 100)
  expect(note).toBeEmptyDOMElement()
  await pass(200)
  expect(note).toHaveTextContent(
    "Lossify is starting after a quiet spell. This usually takes about a minute, and the page opens by itself."
  )
  await pass(PATIENT_MS)
  expect(note).toHaveTextContent(
    "Lossify hasn't started yet. The page keeps trying."
  )
  act(() => heard())
  expect(note).toBeEmptyDOMElement()
})

it("says it over a page that can still be read, and does not call it back online afterwards", async () => {
  render(<OfflineBanner hasNav />, { wrapper })
  expect(screen.queryByRole("status")).toBeNull()
  act(() => starts())
  await pass(SAY_MS + 100)
  expect(screen.getByRole("status")).toHaveTextContent(
    "You can keep reading; changes are saved after that."
  )
  act(() => heard())
  await pass(100)
  expect(screen.queryByRole("status")).toBeNull()
})

it("says that a change waits as long as it waits, and not for one that goes out in a moment", async () => {
  render(
    <>
      <Toaster limit={1} />
      <WaitingChange />
    </>
  )
  const said = () =>
    screen.queryByText(/Your change will be saved in about a minute/)
  act(() => starts())
  let change!: Promise<unknown>
  act(() => void (change = readyForChange()))
  await pass(SAY_MS - 100)
  expect(said()).toBeNull()
  await pass(200)
  expect(said()).toBeInTheDocument()
  // It does not go by itself.
  await pass(60_000)
  expect(said()).toBeInTheDocument()
  act(() => heard())
  await pass(1_000)
  expect(await change).toBe("awake")
  expect(said()).toBeNull()
})
