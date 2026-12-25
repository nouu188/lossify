import { render } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { vi } from "vitest"

import { api } from "@/app/api/base-api"
import { RequireClubAdmin } from "@/app/session/require-club-admin"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { ListedMemberDto, MembershipDto } from "@/contracts/api"
import ClubLayout from "@/pages/club/club-layout"
import HistoryPage from "@/pages/club/history/history-page"
import OverviewPage from "@/pages/club/overview/overview-page"
import ClubPeoplePage from "@/pages/club/people/club-people-page"
import SettingsPage from "@/pages/club/settings/settings-page"
import { json, stubApi } from "@/test/api"

export const aMember = (
  name: string,
  more: Partial<ListedMemberDto> = {}
): ListedMemberDto => ({
  id: name.toLowerCase(),
  name,
  email: null,
  avatarUrl: null,
  role: "member",
  capabilities: ["Vocals"],
  status: "active",
  invitedById: null,
  invitedByName: null,
  joinedAt: "2026-12-01T00:00:00.000Z",
  showIds: [],
  ...more,
})

const ROLES = {
  admin: {
    role: "admin",
    managesShows: true,
    seesMembers: true,
    canInvite: true,
  },
  coordinator: {
    role: "member",
    managesShows: true,
    seesMembers: true,
    canInvite: false,
  },
  /** Ran a show that is over. */
  past: {
    role: "member",
    managesShows: true,
    seesMembers: false,
    canInvite: false,
  },
  member: {
    role: "member",
    managesShows: false,
    seesMembers: false,
    canInvite: false,
  },
} as const

/** The Club area as this person sees it. `answers`: the last part of an address and what the server says to it. */
export function openClub(
  who: keyof typeof ROLES,
  path: string,
  answers: Record<string, (request: Request) => Response | Promise<Response>>
) {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal("scrollBy", vi.fn())
  Element.prototype.scrollIntoView = vi.fn()
  store.dispatch(api.util.resetApiState())
  const membership: MembershipDto = {
    memberId: "me",
    workspaceId: "w",
    workspaceName: "Lossless",
    timezone: "Asia/Ho_Chi_Minh",
    capabilities: [],
    parts: ["Vocals"],
    partsBy: null,
    ...ROLES[who],
  }
  const requests = stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: { id: "u", name: "Me", email: "me@x.org", avatarUrl: null },
        memberships: [membership],
      })
    const key = Object.keys(answers).find((end) => pathname.endsWith(end))
    return key ? answers[key](request) : json([])
  })
  const router = createMemoryRouter(
    [
      {
        path: "/app/club",
        element: <ClubLayout />,
        children: [
          { index: true, element: <OverviewPage /> },
          { path: "people", element: <ClubPeoplePage /> },
          {
            element: <RequireClubAdmin />,
            children: [
              { path: "history", element: <HistoryPage /> },
              { path: "settings", element: <SettingsPage /> },
            ],
          },
        ],
      },
      { path: "*", element: null },
    ],
    { initialEntries: [path] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  return { router, requests }
}
