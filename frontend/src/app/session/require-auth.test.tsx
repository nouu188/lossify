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
import { authApi } from "@/app/api/endpoints/auth"
import {
  useGetWorkspaceQuery,
  workspaceApi,
} from "@/app/api/endpoints/workspace"
import { RequireAuth } from "@/app/session/require-auth"
import { useSignOut } from "@/app/session/use-sign-out"
import { store } from "@/app/store"
import { readDraft, writeDraft } from "@/hooks/use-draft"
import { leavePage } from "@/lib/leave-page"
import { json, stubApi } from "@/test/api"

vi.mock("@/lib/leave-page", () => ({ leavePage: vi.fn() }))

const ME = {
  user: {
    id: "tam",
    name: "Tam Lê",
    email: "tam@lossify.local",
    avatarUrl: null,
  },
  memberships: [{ memberId: "m", workspaceId: "w" }],
}

function LogOutButton() {
  const { signOut } = useSignOut()
  const club = useGetWorkspaceQuery("w")
  return (
    <>
      <button onClick={() => void signOut()}>Log out</button>
      <button onClick={() => void club.refetch()}>Refresh</button>
      <p>{club.data?.name}</p>
    </>
  )
}

/** The login page's code arrives after the answer that the session is over. */
const open = (path: string) => {
  const router = createMemoryRouter(
    [
      {
        path: "/app",
        element: <RequireAuth />,
        children: [{ path: "shows", element: <LogOutButton /> }],
      },
      {
        path: "/login",
        lazy: () =>
          new Promise((resolve) =>
            setTimeout(resolve, 60, { element: <p>Sign in</p> })
          ),
      },
    ],
    { initialEntries: [path] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  return router
}

afterEach(() => {
  cleanup()
  act(() => void store.dispatch(api.util.resetApiState()))
  vi.unstubAllGlobals()
  vi.mocked(leavePage).mockClear()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

describe("RequireAuth", () => {
  it("comes back to the page someone asked for before signing in", async () => {
    stubApi(() => json({ status: 401, code: "auth/session-expired" }, 401))
    const router = open("/app/shows")
    await waitFor(() =>
      expect(router.state.location.search).toBe("?returnTo=%2Fapp%2Fshows")
    )
  })

  it.each([
    ["database-full", undefined, /free plan of the database is used up/],
    ["database-away", { maybeSaved: false }, /can't reach its data/],
  ])(
    "says what the server says is the matter: %s",
    async (reason, values, words) => {
      stubApi(() =>
        json({ status: 503, code: "unavailable", reason, values }, 503)
      )
      open("/app/shows")
      // It asks twice more before that.
      expect(
        await screen.findByText(words, undefined, { timeout: 8_000 })
      ).toBeVisible()
    },
    10_000
  )

  it("says that it is the server when the host in front does not get in", async () => {
    stubApi(() => new Response(null, { status: 403 }))
    open("/app/shows")
    expect(
      await screen.findByText(/^The Lossify server has a fault\./)
    ).toBeVisible()
    expect(screen.queryByText(/Check your connection/)).toBeNull()
  })

  it("opens the page by itself once there is a connection", async () => {
    let hasSignal = false
    stubApi(() => {
      if (!hasSignal) throw new TypeError("Failed to fetch")
      return json(ME)
    })
    open("/app/shows")
    await screen.findByRole("button", { name: "Try again" }, { timeout: 4000 })
    hasSignal = true
    fireEvent(window, new Event("online"))
    expect(await screen.findByRole("button", { name: "Log out" })).toBeVisible()
  })

  it("does not send the next person to the page someone logged out on", async () => {
    let signedIn = true
    stubApi((request) => {
      if (request.url.endsWith("/auth/logout")) {
        signedIn = false
        return new Response(null, { status: 204 })
      }
      return signedIn
        ? json(ME)
        : json({ status: 401, code: "auth/session-expired" }, 401)
    })
    const router = open("/app/shows")
    fireEvent.click(await screen.findByRole("button", { name: "Log out" }))
    await screen.findByText("Sign in")
    expect(router.state.location.pathname + router.state.location.search).toBe(
      "/login"
    )
  })

  it("shows nothing of the page once the session is over, and keeps what was typed", async () => {
    let signedIn = true
    stubApi((request) => {
      if (!signedIn)
        return json({ status: 401, code: "auth/session-expired" }, 401)
      return json(
        request.url.endsWith("/me")
          ? ME
          : { id: "w", name: "Lossless Music Club" }
      )
    })
    const router = open("/app/shows")
    await screen.findByText("Lossless Music Club")
    writeDraft("song", "Diễm Xưa")

    signedIn = false
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }))
    await waitFor(() =>
      expect(screen.queryByText("Lossless Music Club")).toBeNull()
    )
    await screen.findByText("Sign in")
    expect(router.state.location.search).toBe("?returnTo=%2Fapp%2Fshows")
    expect(store.getState().appState.session).toBe("ended")
    expect(readDraft("song")).toBe("Diễm Xưa")
  })

  it("keeps the page when it cannot be loaded again who is signed in", async () => {
    let isBroken = false
    stubApi((request) =>
      isBroken && request.url.endsWith("/me")
        ? json({ status: 403 }, 403)
        : json(
            request.url.endsWith("/me")
              ? ME
              : { id: "w", name: "Lossless Music Club" }
          )
    )
    open("/app/shows")
    await screen.findByText("Lossless Music Club")
    isBroken = true
    await act(async () => {
      await store.dispatch(
        authApi.endpoints.getMe.initiate(undefined, { forceRefetch: true })
      )
    })
    expect(authApi.endpoints.getMe.select()(store.getState()).isError).toBe(
      true
    )
    expect(screen.getByText("Lossless Music Club")).toBeInTheDocument()
  })

  it("does not call it an ended session when a late answer comes after logging out", async () => {
    let signedIn = true
    stubApi((request) => {
      if (request.url.endsWith("/auth/logout")) signedIn = false
      if (!signedIn && !request.url.endsWith("/auth/logout"))
        return json({ status: 401 }, 401)
      return request.url.endsWith("/me")
        ? json(ME)
        : new Response(null, { status: 204 })
    })
    open("/app/shows")
    fireEvent.click(await screen.findByRole("button", { name: "Log out" }))
    await screen.findByText("Sign in")
    await store.dispatch(
      workspaceApi.endpoints.getWorkspace.initiate("w", { forceRefetch: true })
    )
    expect(store.getState().appState.session).toBe("logged-out")
  })
})

describe("a page left open while the person on this device changes", () => {
  const inAnotherTab = (person: string | null) => {
    if (person) window.localStorage.setItem("Lossify.person.v1", person)
    else window.localStorage.removeItem("Lossify.person.v1")
  }

  beforeEach(async () => {
    stubApi((request) =>
      json(
        request.url.endsWith("/me")
          ? ME
          : { id: "w", name: "Lossless Music Club" }
      )
    )
    open("/app/shows")
    await screen.findByText("Lossless Music Club")
    writeDraft("reply", "a private reason")
  })

  it.each([
    [
      "another tab logs out",
      null,
      "/login",
      () => window.dispatchEvent(new StorageEvent("storage")),
    ],
    [
      "another tab signs in somebody else",
      "minh",
      "/app",
      () => window.dispatchEvent(new StorageEvent("storage")),
    ],
    [
      "Back brings the page back",
      null,
      "/login",
      () => window.dispatchEvent(new Event("pageshow")),
    ],
    [
      "a sleeping tab is shown again",
      "minh",
      "/app",
      () => document.dispatchEvent(new Event("visibilitychange")),
    ],
  ])("leaves when %s", (_when, person, goesTo, notice) => {
    inAnotherTab(person)
    notice()
    expect(leavePage).toHaveBeenCalledWith(goesTo)
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("stays for the same person", () => {
    window.dispatchEvent(new StorageEvent("storage"))
    window.dispatchEvent(new Event("pageshow"))
    expect(leavePage).not.toHaveBeenCalled()
  })
})
