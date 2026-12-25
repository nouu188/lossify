import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter, Route, Routes } from "react-router-dom"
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
  vi.restoreAllMocks()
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

it("shows the way out on the login page too, back to the same page of Lossify and nowhere else", async () => {
  stubApi(() => json({ status: 401, code: "auth/session-expired" }, 401))
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/MessengerForiOS;FBAV/482.0.0.0.0;]"
  )
  render(
    <Provider store={store}>
      <MemoryRouter
        initialEntries={["/login?returnTo=%2Fapp%2Fme&fbclid=x#hash"]}
      >
        <LoginPage />
      </MemoryRouter>
    </Provider>
  )
  await screen.findByText(
    "You can't sign in with Google inside the Messenger app. Open this page in your browser to sign in."
  )
  expect(screen.getByRole("link", { name: "Open in browser" })).toHaveAttribute(
    "href",
    `x-safari-http://${window.location.host}/login?returnTo=%2Fapp%2Fme`
  )
  expect(screen.getAllByRole("link")).toHaveLength(1)
})

it("stays as it is after signing in until Home has something to show", async () => {
  let isIn = false
  let answerHome: (response: Response) => void = () => {}
  stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname.endsWith("/auth/config"))
      return json({
        googleClientId: null,
        devLogin: true,
        clubSignUp: true,
        privacyContact: null,
      })
    if (pathname.endsWith("/auth/dev-login")) isIn = true
    if (pathname.endsWith("/home"))
      return new Promise((resolve) => (answerHome = resolve))
    if (!isIn) return json({ status: 401, code: "auth/session-expired" }, 401)
    return json(
      /\/(me|dev-login)$/.test(pathname)
        ? {
            user: { id: "u", name: "An", email: "an@club.example" },
            memberships: [{ workspaceId: "w", memberId: "m" }],
            invitations: [],
          }
        : []
    )
  })
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/app" element={<p>Home</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )
  fireEvent.change(await screen.findByLabelText("Email"), {
    target: { value: "an@club.example" },
  })
  fireEvent.change(screen.getByLabelText("Developer code"), {
    target: { value: "code" },
  })
  fireEvent.click(screen.getByRole("button", { name: /Sign in/ }))
  await waitFor(() =>
    expect(store.getState().api.queries).toHaveProperty('getHome("w")')
  )
  expect(screen.getByLabelText("Developer code")).toBeInTheDocument()
  expect(title()).toBe("Get the show ready")
  answerHome(json({ shows: [] }))
  expect(await screen.findByText("Home")).toBeInTheDocument()
})
