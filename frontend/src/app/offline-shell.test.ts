import { afterEach, expect, it, vi } from "vitest"

import { keepAppOffline } from "@/app/offline-shell"

vi.mock("@/app/member-pages", () => ({
  memberPages: { stage: () => Promise.resolve() },
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it("keeps the app offline on a device without the fallback fonts", async () => {
  const postMessage = vi.fn()
  const missing = vi.fn(() => Promise.reject(new Error("No such font")))
  const vietnamese = vi.fn(() => Promise.resolve())
  vi.stubEnv("PROD", true)
  vi.stubGlobal("navigator", {
    serviceWorker: {
      controller: { postMessage },
      register: () => Promise.resolve(),
      addEventListener: vi.fn(),
    },
  })
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: [{ load: missing }, { load: vietnamese }],
  })

  keepAppOffline()
  window.dispatchEvent(new Event("load"))
  await vi.waitFor(
    () =>
      expect(postMessage).toHaveBeenCalledWith(
        expect.objectContaining({ type: "keep" })
      ),
    { timeout: 4000 }
  )
  expect(vietnamese).toHaveBeenCalled()
})
