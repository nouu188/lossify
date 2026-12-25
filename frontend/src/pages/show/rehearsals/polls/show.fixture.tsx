import { render } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { RehearsalDto, RehearsalPollDto, SongDto } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { aShow, at } from "@/lib/overview.fixture"
import RehearsalEditorPage from "@/pages/show/rehearsals/rehearsal-editor-page"
import RehearsalsPage from "@/pages/show/rehearsals/rehearsals-page"
import { json, stubApi } from "@/test/api"

export const SONG_ID = "0196a000-0000-7000-8000-000000000001"
const PEOPLE = { me: "Tam Lê", an: "Minh An", lan: "Lan" }
const song = {
  id: SONG_ID,
  title: "Tình Cờ",
  artist: "",
  durationSeconds: 240,
  parts: Object.keys(PEOPLE).map((memberId, i) => ({
    id: `part-${i}`,
    name: ["Vocals", "Guitar", "Drums"][i],
    memberIds: [memberId],
  })),
  takes: [],
  cover: aShow(1).space.cover,
} as unknown as SongDto

/** Tue 29 Dec 2026, 19:00–21:00 in the club. */
export const aSetRehearsal = (
  more: Partial<RehearsalDto> = {}
): RehearsalDto => ({
  id: "r",
  spaceId: "s",
  startsAt: at(6 * DAY + 10 * HOUR),
  endsAt: at(6 * DAY + 12 * HOUR),
  location: "Phòng CLB",
  note: "",
  fullCast: false,
  songIds: [SONG_ID],
  calledMemberIds: Object.keys(PEOPLE),
  replies: [],
  previous: null,
  changedAt: null,
  again: null,
  canSuggestTime: false,
  updatedBy: null,
  version: 3,
  updatedAt: at(0),
  ...more,
})

export interface Change {
  method: string
  path: string
  body: Record<string, unknown>
}

/** The tab with the rehearsals of a show in 20 days, or the planner. Everybody is free on Sat 26 Dec, 14:00–22:00. */
export function openShow({
  path = "",
  showIn = 20,
  canManage = true,
  polls = [],
  rehearsals = [],
  slots = [{ from: 3 * DAY + 5 * HOUR, to: 3 * DAY + 13 * HOUR }],
  answer,
}: {
  path?: string
  /** Days until the show. Below 0 it is over. */
  showIn?: number
  canManage?: boolean
  polls?: RehearsalPollDto[]
  rehearsals?: RehearsalDto[]
  slots?: { from: number; to: number }[]
  /** What a change is answered with. It may alter the lists too. */
  answer?: (
    change: Change,
    server: { polls: RehearsalPollDto[]; rehearsals: RehearsalDto[] }
  ) => Response | Promise<Response> | undefined
}) {
  const server = { polls: [...polls], rehearsals: [...rehearsals] }
  const changes: Change[] = []
  const { space } = aShow(showIn, {
    space: { id: "s", workspaceId: "w", name: "Tình Ca", canManage },
  })
  stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    if (request.method !== "GET") {
      const text = await request.text()
      const change = {
        method: request.method,
        path: pathname.replace("/api/spaces/s/", ""),
        body: text ? JSON.parse(text) : {},
      }
      changes.push(change)
      return answer?.(change, server) ?? new Response(null, { status: 204 })
    }
    if (pathname === "/api/me")
      return json({
        user: { id: "u", name: PEOPLE.me },
        memberships: [
          {
            workspaceId: "w",
            memberId: "me",
            role: "member",
            timezone: "Asia/Ho_Chi_Minh",
            parts: [],
            capabilities: [],
            managesShows: canManage,
          },
        ],
        invitations: [],
      })
    if (pathname === "/api/spaces/s")
      return json({
        ...space,
        lineup: [{ id: "l", name: "", songIds: [SONG_ID] }],
      })
    if (pathname.endsWith("/songs")) return json([song])
    if (pathname.endsWith("/members"))
      return json(
        Object.entries(PEOPLE).map(([memberId, name]) => ({
          memberId,
          name,
          avatarUrl: null,
          capabilities: [],
          partsBy: null,
          partsOpen: false,
          role: "member",
        }))
      )
    if (pathname.endsWith("/rehearsal-polls")) return json(server.polls)
    if (pathname.endsWith("/rehearsals")) return json(server.rehearsals)
    if (pathname.endsWith("/availability")) {
      const free = slots.map(({ from, to }, i) => ({
        id: `slot-${i}`,
        startsAt: at(from),
        endsAt: at(to),
      }))
      return json(
        pathname.includes("/spaces/")
          ? {
              members: Object.keys(PEOPLE).map((memberId) => ({
                memberId,
                slots: free,
                busy: [],
                help: null,
              })),
            }
          : { slots: free, help: null }
      )
    }
    if (pathname === "/api/workspaces/w")
      return json({ recentLocations: ["Phòng CLB", "Studio B2"] })
    return json([])
  })
  const router = createMemoryRouter(
    [
      { path: "/app/shows/:spaceId/rehearsals", element: <RehearsalsPage /> },
      ...["new", ":rehearsalId/again", "choosing/:pollId/edit"].map((end) => ({
        path: `/app/shows/:spaceId/rehearsals/${end}`,
        element: <RehearsalEditorPage />,
      })),
      { path: "*", element: null },
    ],
    { initialEntries: [`/app/shows/s/rehearsals${path}`] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  return { changes, server, at: () => router.state.location }
}

export function stubBrowser(stub: (name: string, value: unknown) => void) {
  stub("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  stub(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
}
