import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { useSession } from "@/app/session/use-session"
import { store } from "@/app/store"
import type { JoinPreviewDto, MeDto, MembershipDto } from "@/contracts/api"
import { workspaceSelected } from "@/features/app-state/app-state-slice"
import { aMember } from "@/pages/club/club.fixture"
import JoinPage from "@/pages/public/join-page"
import { json, stubApi } from "@/test/api"

const club = (id: string, name: string): MembershipDto => ({
  memberId: "me",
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
const TRIED = club("tried", "Tried it out")
const REAL: MembershipDto = { ...club("real", "Real Club"), role: "member" }

function open({ people = [aMember("Me")], shows = [] as unknown[] } = {}) {
  let memberships = [TRIED]
  store.dispatch(api.util.resetApiState())
  store.dispatch(workspaceSelected(null))
  const requests = stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: {
          id: "u",
          name: "Me",
          email: "me@x.org",
          avatarUrl: null,
          language: null,
        },
        memberships,
        invitations: [],
        joinRequests: [],
        canStartClub: false,
      } satisfies MeDto)
    if (pathname.endsWith("/tried/members")) return json(people)
    if (pathname.endsWith("/tried/spaces")) return json(shows)
    if (request.method === "DELETE") {
      memberships = [REAL]
      return new Response(null, { status: 204 })
    }
    if (request.method === "POST") {
      memberships = [TRIED, REAL]
      return json(REAL, 201)
    }
    return json({
      workspaceId: "real",
      workspaceName: "Real Club",
      invitedByName: null,
      expired: false,
      alreadyMember: false,
      ask: null,
    } satisfies JoinPreviewDto)
  })
  function Home() {
    return <h1>Home of {useSession().membership?.workspaceName}</h1>
  }
  const router = createMemoryRouter(
    [
      { path: "/join/:code", element: <JoinPage /> },
      { path: "/app", element: <Home /> },
    ],
    { initialEntries: ["/join/abc"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  return () =>
    requests
      .filter((r) => r.method !== "GET")
      .map((r) => new URL(r.url).pathname)
}
const join = async () =>
  fireEvent.click(await screen.findByRole("button", { name: "Join the club" }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("joining with a club of one's own", () => {
  it("deletes the empty one only when asked to, after joining", async () => {
    const changes = open()
    fireEvent.click(
      await screen.findByRole("checkbox", { name: /^Also delete Tried it out/ })
    )
    await join()
    await screen.findByText("Home of Real Club")
    await vi.waitFor(() =>
      expect(changes()).toEqual(["/api/join/abc", "/api/workspaces/tried"])
    )
  })

  it("keeps it otherwise, and opens the club joined last", async () => {
    const changes = open()
    await screen.findByRole("checkbox")
    await join()
    await screen.findByText("Home of Real Club")
    expect(changes()).toEqual(["/api/join/abc"])
  })

  it.each([
    ["somebody else is in it", { people: [aMember("Me"), aMember("An")] }],
    ["it has a show", { shows: [{ id: "s1" }] }],
  ])("offers nothing when %s", async (_why, more) => {
    open(more)
    await screen.findByRole("button", { name: "Join the club" })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole("checkbox")).toBeNull()
  })
})
