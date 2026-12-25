import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { ThemeProvider } from "@/components/theme-provider"
import { NOW } from "@/lib/overview.fixture"
import MePage from "@/pages/me/me-page"
import { json, stubApi } from "@/test/api"

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("opens on the week that a link is about, and keeps the week on show in its address", async () => {
  stubApi((request) =>
    new URL(request.url).pathname === "/api/me"
      ? json({
          user: { id: "u", name: "Minh An", email: "an@example.com" },
          memberships: [
            {
              workspaceId: "w",
              workspaceName: "Lossless",
              memberId: "me",
              role: "member",
              timezone: "Asia/Ho_Chi_Minh",
              parts: [],
            },
          ],
        })
      : json({ slots: [], help: null })
  )
  const router = createMemoryRouter(
    [{ path: "/app/me", element: <MePage /> }],
    {
      initialEntries: ["/app/me?week=2027-01-04#free-time"],
    }
  )
  render(
    <Provider store={store}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </Provider>
  )
  const week = (name: string) => screen.findByRole("grid", { name })
  expect(await week("In 2 weeks, 4–10 Jan")).toBeVisible()
  fireEvent.click(screen.getByRole("button", { name: /^Next week, / }))
  expect(await week("Next week, 28 Dec–3 Jan")).toBeVisible()
  expect(router.state.location.search).toBe("?week=2026-12-28")
})
