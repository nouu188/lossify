import { act, cleanup, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import LoginPage from "@/pages/public/login-page"
import { SignInBox } from "@/pages/public/sign-in-box"
import { json, stubApi } from "@/test/api"

const STUCK = /^Can't sign in\? Try again, or open this link/
const google: { press: () => void; answer: (credential?: string) => void } = {
  press: () => {},
  answer: () => {},
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.spyOn(document, "hasFocus").mockReturnValue(true)
  window.google = {
    accounts: {
      id: {
        initialize: ({ callback }) => {
          google.answer = (credential) => callback({ credential })
        },
        renderButton: (_holder, options) => {
          google.press = options.click_listener as () => void
        },
      },
    },
  }
  stubApi((request) =>
    request.url.endsWith("/auth/config")
      ? json({
          googleClientId: "club",
          devLogin: false,
          clubSignUp: true,
          privacyContact: null,
        })
      : request.url.endsWith("/auth/google")
        ? new Promise<Response>(() => {})
        : json({ status: 401, code: "auth/required" }, 401)
  )
})
afterEach(() => {
  cleanup()
  delete window.google
  act(() => void store.dispatch(api.util.resetApiState()))
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const open = async () => {
  google.press = () => {}
  const before = google.press
  render(
    <Provider store={store}>
      <SignInBox address="http://club.example/join/abc" to="ask" />
    </Provider>
  )
  await vi.waitFor(() => expect(google.press).not.toBe(before))
}
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

it("says why nobody can sign in while nothing can be saved, and not that everything can be read", async () => {
  stubApi((request) =>
    request.url.endsWith("/auth/config")
      ? json({ googleClientId: "club", devLogin: false, clubSignUp: true })
      : json(
          { status: 503, code: "unavailable", reason: "database-full" },
          request.url.endsWith("/auth/google") ? 503 : 401
        )
  )
  await open()
  act(() => google.answer("token"))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /^Nobody can sign in at the moment, .* Tell the person who runs the Lossify server\.$/
  )
})

it.each([
  [403, /^The Lossify server has a fault\. It isn't your connection\./],
  [0, /^Couldn't reach Lossify\. Check your connection/],
])(
  "sends nobody to their connection when something else answers (%i)",
  async (status, words) => {
    stubApi(() => {
      if (status === 0) throw new TypeError("Failed to fetch")
      return new Response(null, { status })
    })
    render(
      <Provider store={store}>
        <SignInBox address="http://club.example/login" to="lossify" />
      </Provider>
    )
    await wait(8_000)
    expect(await screen.findByText(words)).toBeVisible()
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible()
  }
)

describe("when Google gives no answer", () => {
  it("says what else there is once the person is back on the page", async () => {
    await open()
    expect(screen.queryByText(STUCK)).toBeNull()
    act(() => google.press())
    // Google's window is in front.
    vi.mocked(document.hasFocus).mockReturnValue(false)
    await wait(10_000)
    expect(screen.queryByText(STUCK)).toBeNull()

    vi.mocked(document.hasFocus).mockReturnValue(true)
    act(() => void window.dispatchEvent(new Event("focus")))
    await wait(1900)
    expect(screen.queryByText(STUCK)).toBeNull()
    await wait(200)
    expect(screen.getByText(STUCK)).toBeVisible()
    expect(screen.getByRole("button", { name: "Copy link" })).toBeVisible()
  })

  it("says nothing of it after an answer, but that it goes on", async () => {
    await open()
    act(() => google.press())
    act(() => google.answer("token"))
    act(() => void window.dispatchEvent(new Event("focus")))
    await wait(5000)
    expect(screen.queryByText(STUCK)).toBeNull()
    expect(screen.getByText("Signing in…")).toBeVisible()
  })

  it("says it from the start where an iPhone app hides its name", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90"
    )
    await open()
    expect(screen.getByText(STUCK)).toBeVisible()
  })
})

it("shows the way out on the login page too, back to the same page of Lossify and nowhere else", async () => {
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
