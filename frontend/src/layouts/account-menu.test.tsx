import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { ThemeProvider } from "@/components/theme-provider"
import type { MeDto, MembershipDto } from "@/contracts/api"
import { workspaceSelected } from "@/features/app-state/app-state-slice"
import { AccountMenu } from "@/layouts/account-menu"
import { json, stubApi } from "@/test/api"

const club = (id: string): MembershipDto => ({
  memberId: `m-${id}`,
  workspaceId: id,
  workspaceName: `Club ${id}`,
  timezone: "Asia/Ho_Chi_Minh",
  role: "member",
  capabilities: [],
  parts: [],
  managesShows: false,
  seesMembers: false,
  partsBy: null,
  canInvite: false,
})

function open(...clubs: string[]) {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  stubApi(() =>
    json({
      user: {
        id: "linh",
        name: "Linh",
        email: "l@x.vn",
        avatarUrl: null,
        language: null,
      },
      memberships: clubs.map(club),
      invitations: [],
      joinRequests: [],
      canStartClub: false,
    } satisfies MeDto)
  )
  const menu = <AccountMenu trigger={<button>Your account</button>} />
  const router = createMemoryRouter(
    [
      { path: "/app", element: <p>Home</p> },
      { path: "/app/shows/1", element: menu },
    ],
    { initialEntries: ["/app/shows/1"] }
  )
  render(
    <Provider store={store}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </Provider>
  )
  fireEvent.click(screen.getByRole("button", { name: "Your account" }))
}

afterEach(() => {
  cleanup()
  act(() => {
    store.dispatch(api.util.resetApiState())
    store.dispatch(workspaceSelected(null))
  })
  vi.unstubAllGlobals()
})

describe("AccountMenu", () => {
  it("lets somebody in several clubs go to another one", async () => {
    store.dispatch(workspaceSelected("B"))
    open("A", "B")
    expect(
      await screen.findByRole("menuitemradio", { name: "Club B" })
    ).toBeChecked()
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Club A" }))
    expect(await screen.findByText("Home")).toBeVisible()
    expect(store.getState().appState.activeWorkspaceId).toBe("A")
  })

  it("does not mention clubs to somebody who is in one", async () => {
    open("A")
    await screen.findByRole("menuitem", { name: "Me" })
    expect(screen.queryByText("Club")).toBeNull()
  })
})
