import { afterEach, expect, it, vi } from "vitest"

import { notify } from "@/lib/notify"
import { onceLoaded } from "@/lib/once-loaded"

afterEach(() => vi.restoreAllMocks())
const online = (is: boolean) =>
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(is)
const refused = () => vi.spyOn(notify, "error").mockReturnValue(() => {})

it("opens when the code is there, and from then on at once", async () => {
  const load = vi.fn(() => Promise.resolve())
  const show = vi.fn()
  const code = onceLoaded(load)
  code.open(show)
  expect(show).not.toHaveBeenCalled()
  await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(1))
  code.open(show)
  expect(show).toHaveBeenCalledTimes(2)
  expect(load).toHaveBeenCalledTimes(1)
})

it("needs no connection any more once it was loaded ahead", async () => {
  vi.stubGlobal("requestIdleCallback", (run: () => void) => run())
  const load = vi.fn(() => Promise.resolve())
  const show = vi.fn()
  const code = onceLoaded(load)
  code.loadAhead()
  await vi.waitFor(() => expect(load).toHaveBeenCalled())
  await Promise.resolve()
  online(false)
  code.open(show)
  expect(show).toHaveBeenCalledTimes(1)
  vi.unstubAllGlobals()
})

it("leaves the page as it is without a connection, and works once there is one", async () => {
  const error = refused()
  const load = vi.fn(() => Promise.resolve())
  const show = vi.fn()
  const code = onceLoaded(load)
  online(false)
  code.open(show)
  expect(error).toHaveBeenCalledWith(expect.stringMatching(/offline/))
  expect(load).not.toHaveBeenCalled()
  online(true)
  code.open(show)
  await vi.waitFor(() => expect(show).toHaveBeenCalled())
})

it("says it too when the connection goes on the way, and leaves other failures to the error page", async () => {
  const error = refused()
  const show = vi.fn()
  const failing = onceLoaded(() => Promise.reject(new Error()))
  const connection = online(true)
  failing.open(show)
  await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(1))
  failing.open(show)
  connection.mockReturnValue(false)
  await vi.waitFor(() => expect(error).toHaveBeenCalled())
  expect(show).toHaveBeenCalledTimes(1)
})
