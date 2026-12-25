import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { ReactElement } from "react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type {
  InvitationDto,
  MembershipDto,
  WaitingRequestDto,
} from "@/contracts/api"
import { workspaceSelected } from "@/features/app-state/app-state-slice"
import { MyInvitations } from "@/pages/me/my-invitations"
import { MyRequests } from "@/pages/me/my-requests"
import { json, stubApi } from "@/test/api"

const CLUB_B: InvitationDto = {
  id: "b",
  workspaceName: "Club B",
  invitedByName: "Mai",
}

const open = (invitations: InvitationDto[]) =>
  show(<MyInvitations invitations={invitations} />)

function show(element: ReactElement) {
  const requests = stubApi(({ method, url }) => {
    if (method === "DELETE") return new Response(null, { status: 204 })
    if (url.endsWith("/me")) return json({ memberships: [] })
    return json({
      workspaceId: "w-b",
      memberId: "b",
    } satisfies Partial<MembershipDto>)
  })
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  const router = createMemoryRouter(
    [
      {
        path: "/app/me",
        element,
      },
      { path: "/app", element: <p>Home</p> },
    ],
    { initialEntries: ["/app/me"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  return requests
}

afterEach(() => {
  cleanup()
  act(() => {
    store.dispatch(api.util.resetApiState())
    store.dispatch(workspaceSelected(null))
  })
  vi.unstubAllGlobals()
})

describe("requests to join on Me", () => {
  const asked = (id: string): WaitingRequestDto => ({
    id,
    workspaceId: `w-${id}`,
    workspaceName: `Club ${id}`,
  })

  it("are not mentioned when there are none", () => {
    show(<MyRequests requests={[]} />)
    expect(screen.queryByRole("heading")).toBeNull()
  })

  it("can be withdrawn here, also when the link they came from is gone", async () => {
    const requests = show(<MyRequests requests={[asked("C"), asked("D")]} />)
    expect(
      screen.getByRole("heading", { name: "Waiting for the club's answer" })
    ).toBeVisible()
    fireEvent.click(
      screen.getByRole("button", { name: "Withdraw request to Club D" })
    )
    expect(await screen.findByText("Request withdrawn")).toBeVisible()
    const [gone] = requests.filter(({ method }) => method === "DELETE")
    expect(new URL(gone.url).pathname).toBe("/api/me/join-requests/D")
  })
})

describe("invitations on Me", () => {
  it("are not mentioned when there are none", () => {
    open([])
    expect(screen.queryByRole("heading")).toBeNull()
  })

  it("open the new club and say how to get back to the old one", async () => {
    store.dispatch(workspaceSelected("w-a"))
    open([CLUB_B])
    expect(
      screen.getByRole("heading", { name: "Another club invites you" })
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Join Club B" }))
    expect(await screen.findByText("Home")).toBeVisible()
    expect(store.getState().appState.activeWorkspaceId).toBe("w-b")
    expect(
      await screen.findByText("To switch clubs, open your account menu.")
    ).toBeInTheDocument()
  })
})
