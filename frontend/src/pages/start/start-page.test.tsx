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
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { authApi } from "@/app/api/endpoints/auth"
import { RequireAuth } from "@/app/session/require-auth"
import { store } from "@/app/store"
import type { MeDto, MembershipDto } from "@/contracts/api"
import {
  sessionOpened,
  workspaceSelected,
} from "@/features/app-state/app-state-slice"
import StartPage, { type StartState } from "@/pages/start/start-page"
import { isWelcomeSkipped } from "@/pages/welcome/welcome-state"
import { json, stubApi } from "@/test/api"

const CLUB: MembershipDto = {
  memberId: "m1",
  workspaceId: "w1",
  workspaceName: "Rock Club",
  timezone: "Asia/Ho_Chi_Minh",
  role: "admin",
  capabilities: [],
  parts: ["Vocals"],
  managesShows: true,
  seesMembers: true,
  partsBy: null,
  canInvite: true,
}
const LINH: MeDto = {
  user: {
    id: "linh",
    name: "Linh",
    email: "linh@lossify.local",
    avatarUrl: null,
    language: null,
  },
  memberships: [],
  invitations: [],
  joinRequests: [],
  canStartClub: true,
}
const problem = (status: number, code: string, detail: string) =>
  json({ status, code, detail, title: code }, status)

/** A server with one person, who is in `me`. null: nobody is signed in. */
function serve(
  start: Partial<{
    me: MeDto | null
    clubSignUp: boolean
    answer: () => Response
  }> = {}
) {
  const server = { me: LINH as MeDto | null, clubSignUp: true, ...start }
  const requests = stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/auth/config")
      return json({
        googleClientId: null,
        devLogin: true,
        clubSignUp: server.clubSignUp,
        privacyContact: null,
      })
    if (pathname === "/api/me")
      return server.me
        ? json(server.me)
        : problem(401, "auth/session-expired", "")
    if (server.answer) return server.answer()
    server.me = { ...LINH, memberships: [CLUB], canStartClub: false }
    return json(CLUB, 201)
  })
  const posts = () => requests.filter((request) => request.method === "POST")
  return { server, posts }
}

function open(state?: StartState) {
  const seen: string[] = []
  const router = createMemoryRouter(
    [
      { path: "/start", element: <StartPage /> },
      { path: "/login", element: <p>Sign in</p> },
      { path: "/no-club", element: <p>No club</p> },
      {
        path: "/app",
        element: <RequireAuth />,
        children: [{ path: "club", element: <h1>The club</h1> }],
      },
    ],
    { initialEntries: [{ pathname: "/start", state }] }
  )
  router.subscribe(({ location }) =>
    seen.push(location.pathname + location.search)
  )
  const view = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  return { seen, view }
}

const nameField = () => screen.findByLabelText("Club name")
const press = () =>
  fireEvent.click(screen.getByRole("button", { name: "Start the club" }))

afterEach(() => {
  cleanup()
  act(() => {
    store.dispatch(api.util.resetApiState())
    store.dispatch(workspaceSelected(null))
    store.dispatch(sessionOpened())
  })
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

describe("starting a club", () => {
  it("opens the new club at once, on a device that remembers another one", async () => {
    const { posts } = serve()
    store.dispatch(workspaceSelected("club-of-somebody-else"))
    const { seen } = open()
    fireEvent.change(await nameField(), { target: { value: "  Rock Club " } })
    press()
    await screen.findByRole("heading", { name: "The club" })

    expect(await posts()[0].json()).toEqual({
      name: "Rock Club",
      timezone: expect.stringMatching(/\w/),
      language: "en",
    })
    expect(seen.filter((path) => path !== "/start")).toEqual(["/app/club"])
    expect(store.getState().appState.activeWorkspaceId).toBe("w1")
    expect(isWelcomeSkipped("m1")).toBe(true)
  })

  it("asks once when somebody presses twice", async () => {
    const { posts } = serve()
    open()
    const field = await nameField()
    fireEvent.change(field, { target: { value: "Rock Club" } })
    press()
    fireEvent.submit(field.closest("form")!)
    await screen.findByRole("heading", { name: "The club" })
    expect(posts()).toHaveLength(1)
  })

  it("says beside the field that the name is missing", async () => {
    const { posts } = serve()
    open()
    const field = await nameField()
    press()
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription("Enter a club name")
    )
    expect(field).toHaveFocus()
    expect(posts()).toHaveLength(0)
  })

  it("keeps what was typed when it did not work, also after a reload", async () => {
    serve({
      answer: () =>
        problem(409, "limit/reached", "No more clubs can be started today."),
    })
    const { view } = open()
    fireEvent.change(await nameField(), { target: { value: "Rock Club" } })
    press()
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No more clubs can be started today."
    )
    expect(await nameField()).toHaveValue("Rock Club")

    view.unmount()
    open()
    expect(await nameField()).toHaveValue("Rock Club")
  })

  it("leads to the club when another tab was faster", async () => {
    const { server } = serve({
      answer: () => {
        server.me = { ...LINH, memberships: [CLUB], canStartClub: false }
        return problem(409, "workspace/already-in", "You're already in a club.")
      },
    })
    open()
    fireEvent.change(await nameField(), { target: { value: "Rock Club" } })
    press()
    expect(
      await screen.findByRole("link", { name: "Open your club" })
    ).toHaveAttribute("href", "/app")
  })
})

describe("who opens the page", () => {
  it("sends somebody who is not signed in to the login page and back", async () => {
    serve({ me: null })
    const { seen } = open()
    await screen.findByText("Sign in")
    expect(seen.at(-1)).toBe("/login?returnTo=%2Fstart")
  })

  it("leads somebody in a club to it", async () => {
    serve({ me: { ...LINH, memberships: [CLUB], canStartClub: false } })
    open()
    expect(
      await screen.findByRole("heading", {
        name: /You're already in\s*Rock Club/,
      })
    ).toBeVisible()
    expect(screen.queryByLabelText("Club name")).toBeNull()
  })

  it("shows an invitation first, unless they asked for a club of their own", async () => {
    const invitations = [
      { id: "i1", workspaceName: "Club A", invitedByName: "Mai" },
    ]
    serve({ me: { ...LINH, invitations } })
    const { view } = open()
    expect(await screen.findByText("No club")).toBeVisible()

    view.unmount()
    open({ ownClub: true })
    expect(await nameField()).toBeVisible()
  })

  it("does not take the form away when an invitation comes while they type", async () => {
    const { server } = serve()
    open()
    const field = await nameField()
    fireEvent.change(field, { target: { value: "Rock Club" } })
    server.me = {
      ...LINH,
      invitations: [{ id: "i1", workspaceName: "Club A", invitedByName: null }],
    }
    await act(async () => {
      await store.dispatch(
        authApi.endpoints.getMe.initiate(undefined, { forceRefetch: true })
      )
    })
    expect(field).toHaveValue("Rock Club")
    expect(field).toBeVisible()
  })

  it.each([
    ["signed out", null, "/login"],
    ["signed in", { ...LINH, canStartClub: false }, "/no-club"],
  ])(
    "says how to get in when no new clubs are taken, %s",
    async (_who, me, way) => {
      serve({ me, clubSignUp: false })
      open()
      expect(
        await screen.findByRole("heading", {
          name: "You can't start a club here",
        })
      ).toBeVisible()
      expect(screen.getByRole("link")).toHaveAttribute("href", way)
    }
  )
})
