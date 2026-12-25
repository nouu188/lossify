import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import LoginPage from "@/pages/public/login-page"
import { json, stubApi } from "@/test/api"

const open = (path: string, clubSignUp: boolean) => {
  stubApi((request) =>
    request.url.endsWith("/auth/config")
      ? json({
          googleClientId: null,
          devLogin: true,
          clubSignUp,
          privacyContact: null,
        })
      : json({ status: 401, code: "auth/session-expired" }, 401)
  )
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <LoginPage />
      </MemoryRouter>
    </Provider>
  )
  return screen.findByLabelText("Developer code")
}
const title = () => screen.getByRole("heading", { level: 1 }).textContent

afterEach(() => {
  cleanup()
  act(() => void store.dispatch(api.util.resetApiState()))
  vi.unstubAllGlobals()
})

describe("starting a club from the login page", () => {
  it("offers it quietly", async () => {
    await open("/login", true)
    expect(title()).toBe("Get the show ready")
    expect(
      screen.getByRole("link", { name: "start a new club" })
    ).toHaveAttribute("href", "/start")
  })

  it("says what the sign-in is for", async () => {
    await open("/login?returnTo=%2Fstart", true)
    expect(title()).toBe("Start a club")
  })

  it("promises nothing where no new clubs are taken", async () => {
    await open("/login?returnTo=%2Fstart", false)
    await waitFor(() => expect(title()).toBe("Get the show ready"))
    expect(screen.queryByRole("link", { name: "start a new club" })).toBeNull()
  })
})
