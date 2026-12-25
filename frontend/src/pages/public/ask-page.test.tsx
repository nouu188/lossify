import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { JoinPreviewDto, MeDto, MembershipDto } from "@/contracts/api"
import {
  sessionOpened,
  workspaceSelected,
} from "@/features/app-state/app-state-slice"
import JoinPage from "@/pages/public/join-page"
import PrivacyPage from "@/pages/public/privacy-page"
import { json, stubApi } from "@/test/api"

type Ask = NonNullable<JoinPreviewDto["ask"]>

const OTHER: MembershipDto = {
  memberId: "m",
  workspaceId: "other",
  workspaceName: "Other Club",
  timezone: "Asia/Ho_Chi_Minh",
  role: "admin",
  capabilities: [],
  parts: [],
  managesShows: true,
  seesMembers: true,
  partsBy: null,
  canInvite: true,
}
const CLUB: MembershipDto = {
  ...OTHER,
  memberId: "new",
  workspaceId: "w",
  workspaceName: "Lossless",
  role: "member",
}
const person = (id: string, memberships: MembershipDto[]): MeDto => ({
  user: {
    id,
    name: id,
    email: `${id}@x.org`,
    avatarUrl: null,
    language: null,
  },
  memberships,
  invitations: [],
  joinRequests: [],
  canStartClub: false,
})
const WAITING = { id: "r", createdAt: "2026-12-25T00:00:00Z", askAgainAt: null }

interface Server {
  /** null: signed out. */
  who: string | null
  memberships: MembershipDto[]
  request: Ask["request"]
  isOpen: boolean
  isMember: boolean
  /** Of the next request to join. */
  refusal: Response | null
  hasSignal: boolean
}

/** The page with a small server behind it, whose state a test may change while it is open. */
function open(first: Partial<Server> = {}) {
  const server: Server = {
    who: "linh",
    memberships: [],
    request: null,
    isOpen: true,
    isMember: false,
    refusal: null,
    hasSignal: true,
    ...first,
  }
  const preview = (): JoinPreviewDto => ({
    workspaceId: "w",
    workspaceName: "Lossless",
    invitedByName: null,
    expired: false,
    alreadyMember: server.isMember,
    ask: server.isMember
      ? null
      : {
          open: server.isOpen,
          parts: server.who ? ["Vocals", "Bass"] : [],
          request: server.who ? server.request : null,
        },
  })
  const requests = stubApi(async (request) => {
    const path = new URL(request.url).pathname.replace("/api/", "")
    if (path === "auth/config")
      return json({
        googleClientId: null,
        devLogin: true,
        clubSignUp: true,
        privacyContact: null,
      })
    if (path === "auth/logout") {
      server.who = null
      return new Response(null, { status: 204 })
    }
    if (path === "auth/dev-login") {
      const { email } = (await request.clone().json()) as { email: string }
      server.who = email.split("@")[0]
      return json(person(server.who, server.memberships))
    }
    if (path === "me")
      return server.who
        ? json(person(server.who, server.memberships))
        : json({ status: 401, code: "auth/required" }, 401)
    if (request.method === "DELETE") {
      server.request = null
      return new Response(null, { status: 204 })
    }
    if (path === "join/abc/request") {
      if (!server.hasSignal) throw new TypeError("Failed to fetch")
      if (server.refusal) return server.refusal.clone()
      if (server.isOpen) server.request = WAITING
      return json(preview())
    }
    return json(preview())
  })
  const router = createMemoryRouter(
    [
      { path: "/join/:code", element: <JoinPage /> },
      { path: "/app", element: <p>Home</p> },
      { path: "/privacy", element: <PrivacyPage /> },
      { path: "/login", element: <p>Login page</p> },
    ],
    { initialEntries: ["/join/abc?fbclid=x#y"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  const sent = (method: string) =>
    requests.filter((request) => request.method === method)
  return { server, router, requests, sent }
}
const intro = () => screen.getByRole("heading", { level: 1 }).textContent
const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }))
const signIn = async (email: string) => {
  fireEvent.change(await screen.findByLabelText("Email"), {
    target: { value: email },
  })
  fireEvent.change(screen.getByLabelText("Developer code"), {
    target: { value: "code" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }))
}

beforeEach(() => {
  store.dispatch(api.util.resetApiState())
  store.dispatch(workspaceSelected(null))
  store.dispatch(sessionOpened())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

describe("asking to join", () => {
  it("signs people in on the page and then loads what it is for them", async () => {
    const { router, sent } = open({ who: null })
    await screen.findByText(/^The club uses Lossify to plan songs/)
    await signIn("linh@x.org")

    await screen.findByRole("button", { name: "Bass" })
    expect(intro()).toBe("Ask to joinLossless")
    expect(router.state.location.pathname).toBe("/join/abc")
    expect(sent("GET").filter((r) => r.url.includes("/join/abc"))).toHaveLength(
      2
    )
    // The button they pressed is gone, so the keyboard goes on from the title.
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    )
  })

  it("sends what they chose and wrote, and says that the club has to answer", async () => {
    const { sent } = open()
    await press("Bass")
    fireEvent.change(
      screen.getByLabelText("So the club recognises you (optional)"),
      { target: { value: " Law, 2nd year " } }
    )
    await press("Ask to join")

    await waitFor(() =>
      expect(intro()).toBe("Waiting for the club's answerLossless")
    )
    expect(await sent("POST")[0].json()).toEqual({
      capabilities: ["Bass"],
      note: "Law, 2nd year",
    })
  })

  it("needs nothing but the button", async () => {
    const { sent } = open()
    await press("Ask to join")
    await screen.findByRole("button", { name: "Withdraw request" })
    expect(await sent("POST")[0].json()).toEqual({
      capabilities: [],
      note: null,
    })
  })

  it("keeps what they typed when the server says no, and when they read about privacy", async () => {
    const { router } = open({
      refusal: json(
        {
          status: 409,
          code: "forbidden",
          reason: "request/max-open",
          values: { max: 5 },
        },
        409
      ),
    })
    await press("Bass")
    await press("Ask to join")
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You can have up to 5 open requests."
    )
    const chosen = () => screen.getByRole("button", { name: "Bass" })
    expect(chosen()).toHaveAttribute("aria-pressed", "true")

    fireEvent.click(screen.getByRole("link", { name: "Privacy" }))
    await screen.findByRole("heading", { level: 1, name: "Privacy" })
    fireEvent.click(screen.getByRole("link", { name: "Back" }))
    await waitFor(() =>
      expect(chosen()).toHaveAttribute("aria-pressed", "true")
    )
    expect(router.state.location.pathname).toBe("/join/abc")
  })

  it("never offers to delete a club of one's own", async () => {
    const { requests } = open({ memberships: [OTHER] })
    await screen.findByRole("button", { name: "Ask to join" })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole("checkbox")).toBeNull()
    expect(requests.some((r) => r.url.includes("workspaces/other"))).toBe(false)
  })

  it("shows what the server says, not that it was sent", async () => {
    const { server } = open()
    await screen.findByRole("button", { name: "Ask to join" })
    server.isOpen = false
    await press("Ask to join")
    await screen.findByText("The club isn't taking new requests right now.")
  })

  it("asks for a connection only for as long as there is none", async () => {
    const { server } = open({ hasSignal: false })
    await press("Ask to join")
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You're offline. Try again when you're connected."
    )
    server.hasSignal = true
    fireEvent(window, new Event("online"))
    expect(screen.queryByRole("alert")).toBeNull()
    server.refusal = json({ status: 503, code: "x", title: "x" }, 503)
    await press("Ask to join")
    const said = (await screen.findByRole("alert")).textContent
    // Something else went wrong: a connection does not change that.
    fireEvent(window, new Event("online"))
    expect(screen.getByRole("alert")).toHaveTextContent(said!)
  })
})

describe("after asking", () => {
  it("withdraws without a question, and the form is back as it was sent", async () => {
    open()
    await press("Bass")
    const line = "So the club recognises you (optional)"
    fireEvent.change(screen.getByLabelText(line), {
      target: { value: "Law, 2nd yaer" },
    })
    await press("Ask to join")
    await press("Withdraw request")
    await screen.findByText("Request withdrawn")
    expect(await screen.findByRole("button", { name: "Bass" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    expect(screen.getByLabelText(line)).toHaveValue("Law, 2nd yaer")
  })

  it("forgets what was sent once they are in", async () => {
    const { server } = open()
    await press("Bass")
    await press("Ask to join")
    await screen.findByRole("button", { name: "Withdraw request" })
    expect(window.sessionStorage).toHaveLength(1)
    server.isMember = true
    server.memberships = [CLUB]
    act(() => void window.dispatchEvent(new Event("focus")))
    await waitFor(() => expect(intro()).toBe("You're already inLossless"))
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("lets members of another club go on while they wait, and nobody else", async () => {
    open({ request: WAITING, memberships: [OTHER] })
    await screen.findByRole("button", { name: "Withdraw request" })
    expect(screen.getByRole("link", { name: "Go to Lossify" })).toHaveAttribute(
      "href",
      "/app"
    )
    cleanup()
    store.dispatch(api.util.resetApiState())
    open({ request: WAITING })
    await screen.findByRole("button", { name: "Withdraw request" })
    expect(screen.queryByRole("link", { name: "Go to Lossify" })).toBeNull()
  })

  it("looks again after a no, too: it can be taken back, or be over", async () => {
    const request = { ...WAITING, askAgainAt: "2027-01-07T05:00:00Z" }
    const { server } = open({ request })
    await screen.findByText(/You can ask again from/)
    server.request = null
    act(() => void window.dispatchEvent(new Event("focus")))
    await screen.findByRole("button", { name: "Ask to join" })
  })

  it("does not say withdrawn when a club admin was faster", async () => {
    const { server } = open({ request: WAITING })
    await screen.findByRole("button", { name: "Withdraw request" })
    server.isMember = true
    server.memberships = [CLUB]
    await press("Withdraw request")
    await screen.findByText("You're in Lossless")
    expect(screen.queryByText("Request withdrawn")).toBeNull()
    await waitFor(() => expect(intro()).toBe("You're already inLossless"))
  })

  it("sees the yes when they come back, and opens only once the session knows the club", async () => {
    const { server, router } = open({
      request: WAITING,
      memberships: [OTHER],
    })
    await screen.findByRole("button", { name: "Withdraw request" })
    server.isMember = true
    server.memberships = [OTHER, CLUB]
    act(() => void window.dispatchEvent(new Event("focus")))

    await waitFor(() => expect(intro()).toBe("You're already inLossless"))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Open Lossify" })
      ).not.toHaveAttribute("aria-disabled")
    )
    await press("Open Lossify")
    expect(router.state.location.pathname).toBe("/app")
    expect(store.getState().appState.activeWorkspaceId).toBe("w")
  })

  it("says when they can ask again, and lets members of another club go on", async () => {
    const request = { ...WAITING, askAgainAt: "2027-01-07T05:00:00Z" }
    open({ request, memberships: [OTHER] })
    await screen.findByText(/You can ask again from Thu 7 Jan\.$/)
    expect(screen.getByRole("link", { name: "Go to Lossify" })).toHaveAttribute(
      "href",
      "/app"
    )
    expect(screen.queryByRole("button", { name: "Ask to join" })).toBeNull()
  })

  it("still shows the request while the link is off", async () => {
    open({ request: WAITING, isOpen: false })
    await screen.findByRole("button", { name: "Withdraw request" })
  })

  it("lets people sign in for their answer while the link is off", async () => {
    open({ who: null, isOpen: false })
    await screen.findByText("The club isn't taking new requests right now.")
    screen.getByText("Already asked? Sign in to see the answer.")
    await screen.findByLabelText("Email")
  })

  it("offers nothing to somebody in no club whom the link lets do nothing", async () => {
    open({ isOpen: false })
    await screen.findByText("The club isn't taking new requests right now.")
    expect(screen.queryByRole("link")).toBeNull()
  })
})

it("stays on the link when somebody uses another account", async () => {
  const { router, sent } = open()
  await press("Bass")
  await press("Use a different account")
  await signIn("mai@x.org")
  await screen.findByText("Signed in as mai@x.org")
  expect(router.state.location.pathname).toBe("/join/abc")
  // The next person starts with nothing chosen.
  expect(screen.getByRole("button", { name: "Bass" })).toHaveAttribute(
    "aria-pressed",
    "false"
  )
  expect(sent("POST").map((r) => new URL(r.url).pathname)).toEqual([
    "/api/auth/logout",
    "/api/auth/dev-login",
  ])
})

describe("inside another app", () => {
  const ANDROID =
    "Mozilla/5.0 (Linux; Android 14; SM-A546E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36"
  const inside = (ua: string) =>
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua)

  it("shows only the way out, with an address that the app added nothing to", async () => {
    inside(`${ANDROID} [FB_IAB/FB4A;FBAV/488.0.0.0.0;]`)
    const { requests } = open({ who: null })
    await screen.findByText(
      /^You can't sign in with Google inside the Facebook app\./
    )
    expect(
      screen.getByRole("link", { name: "Open in browser" })
    ).toHaveAttribute(
      "href",
      `intent://${window.location.host}/join/abc#Intent;scheme=http;end`
    )
    expect(document.head.innerHTML).not.toContain("accounts.google.com")
    expect(requests.some((r) => r.url.includes("auth/config"))).toBe(false)
  })

  it("says where to paste the address", async () => {
    inside(`${ANDROID} Zalo android/24110100`)
    vi.stubGlobal("navigator", {
      ...navigator,
      userAgent: navigator.userAgent,
      clipboard: { writeText: () => Promise.resolve() },
    })
    open({ who: null })
    await press("Copy link")
    await screen.findByText("Copied. Paste it into Chrome or Safari.")
  })

  it("shows the address when it cannot be copied", async () => {
    inside(`${ANDROID} Zalo android/24110100`)
    vi.stubGlobal("navigator", {
      ...navigator,
      userAgent: navigator.userAgent,
      clipboard: { writeText: () => Promise.reject(new Error("no")) },
    })
    open({ who: null })
    await press("Copy link")
    expect(await screen.findByRole("alert")).toHaveTextContent(
      `${window.location.origin}/join/abc`
    )
  })
})
