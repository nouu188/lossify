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
import { RequireAuth } from "@/app/session/require-auth"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type {
  InvitationDto,
  MeDto,
  MembershipDto,
  WaitingRequestDto,
} from "@/contracts/api"
import {
  sessionOpened,
  workspaceSelected,
} from "@/features/app-state/app-state-slice"
import NoClubPage from "@/pages/public/no-club-page"
import { json, stubApi } from "@/test/api"

const CLUB_A: InvitationDto = {
  id: "a",
  workspaceName: "Club A",
  invitedByName: "Mai",
}
const CLUB_B: InvitationDto = {
  id: "b",
  workspaceName: "Club B",
  invitedByName: null,
}
const asked = (id: string, workspaceName: string): WaitingRequestDto => ({
  id,
  workspaceId: `w-${id}`,
  workspaceName,
})
const membershipOf = (invitation: InvitationDto): MembershipDto => ({
  memberId: invitation.id,
  workspaceId: `w-${invitation.id}`,
  workspaceName: invitation.workspaceName,
  timezone: "Asia/Ho_Chi_Minh",
  role: "member",
  capabilities: [],
  parts: ["Vocals"],
  managesShows: false,
  seesMembers: false,
  partsBy: null,
  canInvite: false,
})

function open({
  canStartClub = true,
  invitations = [],
  takenBack = false,
  joinRequests = [],
}: {
  canStartClub?: boolean
  invitations?: InvitationDto[]
  /** The club removed the invitation while the page was open. */
  takenBack?: boolean
  /** Clubs they have asked to join. */
  joinRequests?: WaitingRequestDto[]
} = {}) {
  const me: MeDto = {
    user: {
      id: "linh",
      name: "Linh",
      email: "l@x.vn",
      avatarUrl: null,
      language: null,
    },
    memberships: [],
    invitations,
    joinRequests,
    canStartClub,
  }
  const requests = stubApi((request) => {
    if (request.method === "GET") return json(me)
    const [, , , what, id] = new URL(request.url).pathname.split("/")
    if (what === "join-requests") {
      me.joinRequests = me.joinRequests.filter((r) => r.id !== id)
      return new Response(null, { status: 204 })
    }
    const answered = me.invitations.find((i) => i.id === id)!
    me.invitations = me.invitations.filter((i) => i.id !== id)
    if (takenBack)
      return json(
        {
          status: 404,
          code: "common/not-found",
          title: "Not found",
          detail: "This invitation isn't open any more.",
        },
        404
      )
    if (request.method === "DELETE") return new Response(null, { status: 204 })
    me.memberships = [membershipOf(answered)]
    return json(me.memberships[0])
  })
  const router = createMemoryRouter(
    [
      {
        element: <RequireAuth allowNoClub />,
        children: [{ path: "/no-club", element: <NoClubPage /> }],
      },
      { path: "/join/:code", element: <p>Invitation</p> },
      { path: "/app", element: <p>Home</p> },
    ],
    { initialEntries: ["/no-club"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  const changes = () =>
    requests
      .filter((r) => r.method !== "GET")
      .map((r) => `${r.method} ${new URL(r.url).pathname}`)
  return { router, changes }
}
const paste = async (value: string) => {
  fireEvent.change(await screen.findByLabelText("Invite link"), {
    target: { value },
  })
  fireEvent.click(screen.getByRole("button", { name: "Open" }))
}
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }))
const reset = () =>
  act(() => {
    store.dispatch(api.util.resetApiState())
    store.dispatch(workspaceSelected(null))
    store.dispatch(sessionOpened())
  })

beforeEach(() =>
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
)
afterEach(() => {
  cleanup()
  reset()
  vi.unstubAllGlobals()
})

describe("NoClubPage", () => {
  it("opens a pasted invite link", async () => {
    const { router } = open()
    await paste("Join us https://lossify.club/join/abc_DEF-123 !")
    await screen.findByText("Invitation")
    expect(router.state.location.pathname).toBe("/join/abc_DEF-123")
  })

  it("says beside the field what a link looks like", async () => {
    open()
    await paste("rock club")
    const field = screen.getByLabelText("Invite link")
    expect(field).toHaveAccessibleDescription(/It looks like .+\/join\/…$/)
    expect(field).toHaveFocus()
    expect(field).toHaveValue("rock club")
  })

  it("offers a new club only where one can be started", async () => {
    open()
    expect(
      await screen.findByRole("link", { name: "Start a club" })
    ).toHaveAttribute("href", "/start")
    cleanup()
    reset()
    open({ canStartClub: false })
    await screen.findByText(/Signed in as l@x.vn/)
    expect(screen.queryByRole("link", { name: "Start a club" })).toBeNull()
  })
})

describe("an invitation by email", () => {
  it("is what the page is about, and Join opens that club", async () => {
    store.dispatch(workspaceSelected("club-of-somebody-else"))
    const { changes } = open({ invitations: [CLUB_A] })
    expect(
      await screen.findByRole("heading", {
        name: /Mai invites you to join\s*Club A/,
      })
    ).toBeVisible()
    press("Join Club A")
    expect(await screen.findByText("Home")).toBeVisible()
    expect(changes()).toEqual(["POST /api/me/invitations/a/accept"])
    expect(store.getState().appState.activeWorkspaceId).toBe("w-a")
  })

  it("goes away with Decline, once they are sure, and the keyboard starts at the title", async () => {
    const { changes } = open({ invitations: [CLUB_A] })
    await screen.findByText("Mai invites you to join")
    press("Decline the invitation to Club A")
    expect(
      await screen.findByText(/Lossify doesn't notify the club/)
    ).toBeVisible()
    expect(changes()).toEqual([])
    press("Decline")
    const title = await screen.findByRole("heading", {
      name: "This account isn't in a club yet",
    })
    expect(changes()).toEqual(["DELETE /api/me/invitations/a"])
    await waitFor(() => expect(title).toHaveFocus())
  })

  it("several are a list, and somebody unknown is not made up", async () => {
    open({ invitations: [CLUB_B, CLUB_A] })
    await screen.findByRole("heading", { name: "You're invited to 2 clubs" })
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(
      ["Club BJoinDecline", "Club AMai invited youJoinDecline"]
    )
  })

  it("that the club took back says so and goes away", async () => {
    open({ invitations: [CLUB_A], takenBack: true })
    await screen.findByText("Mai invites you to join")
    press("Join Club A")
    expect(
      await screen.findByText("This invitation isn't open any more.")
    ).toBeInTheDocument()
    expect(
      await screen.findByRole("heading", {
        name: "This account isn't in a club yet",
      })
    ).toBeVisible()
  })
})

describe("a request to join that waits for its answer", () => {
  it("is what the page is about, until it is withdrawn", async () => {
    const { changes } = open({ joinRequests: [asked("a", "Club A")] })
    await screen.findByRole("heading", {
      level: 1,
      name: /Waiting for the club's answer\s*Club A/,
    })
    // Asking is the way in, so a club of one's own is no longer the first thing to press.
    screen.getByRole("link", { name: "Start a club" })
    press("Withdraw request")
    expect(await screen.findByText("Request withdrawn")).toBeVisible()
    expect(changes()).toEqual(["DELETE /api/me/join-requests/a"])
    await waitFor(() =>
      expect(
        screen.getByRole("heading", {
          name: "This account isn't in a club yet",
        })
      ).toHaveFocus()
    )
  })

  it("several are a list, each with its own button", async () => {
    const { changes } = open({
      joinRequests: [asked("a", "Club A"), asked("b", "Club B")],
    })
    await screen.findByRole("heading", { name: "2 clubs have your request" })
    press("Withdraw request to Club B")
    await screen.findByRole("heading", { level: 1, name: /Club A$/ })
    expect(changes()).toEqual(["DELETE /api/me/join-requests/b"])
  })

  it("comes after the club that has invited them", async () => {
    open({ invitations: [CLUB_A], joinRequests: [asked("b", "Club B")] })
    await screen.findByRole("heading", {
      level: 1,
      name: /Mai invites you to join\s*Club A/,
    })
    expect(
      screen.getByRole("heading", { name: "Waiting for the club's answer" })
    ).toBeVisible()
    expect(screen.getByRole("listitem")).toHaveTextContent("Club B")
  })
})
