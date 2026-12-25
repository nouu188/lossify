import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { skipToken } from "@reduxjs/toolkit/query"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { RequireAuth } from "@/app/session/require-auth"
import { useSession } from "@/app/session/use-session"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { MeDto, MemberDto, MembershipDto } from "@/contracts/api"
import { savedLineup, saveLineup } from "@/lib/stage-memory"
import { LeaveClub } from "@/pages/me/leave-club"
import { json, stubApi } from "@/test/api"

const club = (id: string, name: string): MembershipDto => ({
  memberId: `me-${id}`,
  workspaceId: id,
  workspaceName: name,
  timezone: "Asia/Ho_Chi_Minh",
  role: "admin",
  capabilities: [],
  parts: [],
  managesShows: true,
  seesMembers: true,
  partsBy: null,
  canInvite: true,
})
const ROCK = club("rock", "Rock Club")
const person = (id: string, change: Partial<MemberDto> = {}): MemberDto => ({
  id,
  name: id,
  email: null,
  avatarUrl: null,
  role: "member",
  capabilities: [],
  status: "active",
  invitedById: null,
  invitedByName: null,
  joinedAt: null,
  ...change,
})
const ME = person("me-rock", { role: "admin" })

function open(
  members: MemberDto[],
  { clubs = [ROCK], refuse }: { clubs?: MembershipDto[]; refuse?: object } = {}
) {
  let memberships = clubs
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  const requests = stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (request.method === "DELETE") {
      if (refuse) return json(refuse, 409)
      memberships = memberships.filter(
        ({ workspaceId }) => !pathname.includes(workspaceId)
      )
      return new Response(null, { status: 204 })
    }
    if (pathname.endsWith("/members")) return json(members)
    if (pathname.endsWith("/spaces"))
      return memberships.some((m) => pathname.includes(m.workspaceId))
        ? json([])
        : json({}, 404)
    return json({
      user: {
        id: "linh",
        name: "Linh",
        email: "l@x.vn",
        avatarUrl: null,
        language: null,
      },
      memberships,
      invitations: [],
      joinRequests: [],
      canStartClub: memberships.length === 0,
    } satisfies MeDto)
  })
  function Me() {
    const { membership } = useSession()
    // The side menu lists the shows of the club on every page.
    useListSpacesQuery(membership?.workspaceId ?? skipToken)
    return membership && <LeaveClub membership={membership} />
  }
  const router = createMemoryRouter(
    [
      {
        path: "/app",
        element: <RequireAuth />,
        children: [
          { index: true, element: <h1>Home</h1> },
          { path: "me", element: <Me /> },
          { path: "club/people", element: <h1>People</h1> },
        ],
      },
      { path: "/no-club", element: <h1>No club</h1> },
    ],
    { initialEntries: ["/app/me"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  return {
    router,
    requests,
    deleted: () =>
      requests
        .filter((request) => request.method === "DELETE")
        .map((request) => new URL(request.url).pathname),
  }
}

const press = async (name: string) =>
  fireEvent.click((await screen.findAllByRole("button", { name })).at(-1)!)

afterEach(() => {
  cleanup()
  act(() => void store.dispatch(api.util.resetApiState()))
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe("the way out of a club", () => {
  it("lets the last person delete it, and knows at once that there is none", async () => {
    saveLineup("show", {
      savedAt: 1,
      showName: "Acoustic Night",
      memberId: "me-rock",
      order: [],
    })
    const { deleted } = open([ME, person("mai", { status: "invited" })])
    await press("Delete the club")
    const name = await screen.findByLabelText(/to confirm/)
    await press("Delete the club")
    expect(deleted()).toEqual([])

    fireEvent.change(name, { target: { value: "Rock Club" } })
    await press("Delete the club")
    await screen.findByRole("heading", { name: "No club" })
    expect(deleted()).toEqual(["/api/workspaces/rock"])
    expect(await screen.findByText("Deleted Rock Club")).toBeVisible()
    expect(savedLineup("show")).toBeNull()
  })

  it("goes on in the other club when there is one", async () => {
    open([ME], { clubs: [club("jazz", "Jazz Club"), ROCK] })
    await press("Delete Rock Club")
    fireEvent.change(await screen.findByLabelText(/to confirm/), {
      target: { value: "Rock Club" },
    })
    await press("Delete the club")
    await screen.findByRole("heading", { name: "Home" })
  })

  it("asks nothing more about the club that was left", async () => {
    const { requests } = open([ME, person("mai", { role: "admin" })], {
      clubs: [club("jazz", "Jazz Club"), ROCK],
    })
    await press("Leave Rock Club")
    await press("Leave the club")
    await screen.findByRole("heading", { name: "Home" })
    const left = requests.findIndex((request) => request.method === "DELETE")
    expect(
      requests
        .slice(left + 1)
        .filter((request) => request.url.includes("/workspaces/rock"))
    ).toEqual([])
  })

  it("stays when somebody joined in the meantime, and says so", async () => {
    const { router } = open([ME], {
      refuse: {
        status: 409,
        code: "workspace/not-empty",
        title: "",
        detail: "Other people are in this club.",
      },
    })
    await press("Delete the club")
    fireEvent.change(await screen.findByLabelText(/to confirm/), {
      target: { value: "Rock Club" },
    })
    await press("Delete the club")
    expect(
      await screen.findByText("Other people are in this club.")
    ).toBeVisible()
    expect(router.state.location.pathname).toBe("/app/me")
  })

  it("shows the only admin where to choose another one", async () => {
    const { deleted } = open([ME, person("mai")])
    await press("Leave the club")
    await press("Choose a club admin")
    await screen.findByRole("heading", { name: "People" })
    expect(deleted()).toEqual([])
  })

  it("lets one of several admins leave", async () => {
    const { deleted } = open([ME, person("mai", { role: "admin" })])
    await press("Leave the club")
    await press("Leave the club")
    await waitFor(() =>
      expect(deleted()).toEqual(["/api/workspaces/rock/members/me-rock"])
    )
    await screen.findByRole("heading", { name: "No club" })
  })
})
