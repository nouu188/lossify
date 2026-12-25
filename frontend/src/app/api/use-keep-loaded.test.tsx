import { act, cleanup, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { useKeepLoaded } from "@/app/api/use-keep-loaded"
import { store } from "@/app/store"
import { json, stubApi } from "@/test/api"

const shows = () =>
  spacesApi.endpoints.getSpace.select("s")(store.getState()).data
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

let isOffline = false
let requests: Request[]
beforeEach(async () => {
  vi.useFakeTimers()
  isOffline = false
  requests = stubApi(() => {
    if (isOffline) throw new TypeError("Failed to fetch")
    return json({ id: "s", name: "Tình Ca" })
  })
  store.dispatch(api.util.resetApiState())
  // A page has asked for it and is left now.
  const page = store.dispatch(spacesApi.endpoints.getSpace.initiate("s"))
  await page
  page.unsubscribe()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const open = () =>
  renderHook(useKeepLoaded, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    ),
  })

it("keeps what the page before has loaded, for as long as this one is open", async () => {
  const { unmount } = open()
  await wait(10 * 60_000)
  expect(shows()).toMatchObject({ name: "Tình Ca" })
  // Nothing was asked for because of that.
  expect(requests).toHaveLength(1)
  unmount()
  await wait(61_000)
  expect(shows()).toBeUndefined()
})

it("keeps it also when something changes while there is no connection", async () => {
  open()
  await wait(0)
  isOffline = true
  store.dispatch(api.util.invalidateTags([{ type: "Space", id: "s" }]))
  await wait(1000)
  expect(requests.length).toBeGreaterThan(1)
  expect(shows()).toMatchObject({ name: "Tình Ca" })
})
