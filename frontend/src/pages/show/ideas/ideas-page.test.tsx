import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { SongDto } from "@/contracts/api"
import { aShow } from "@/lib/overview.fixture"
import IdeasPage from "@/pages/show/ideas/ideas-page"
import { AN, makeSong, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const idea = (changes: Partial<SongDto>) =>
  makeSong({
    title: "Tình Cờ",
    parts: [],
    proposedBy: { memberId: AN, name: "Minh An" },
    ...changes,
  })
const liked = (memberId: string) =>
  ({ memberId, liked: true }) as SongDto["takes"][number]

/** An, a member, looks at the ideas. */
async function open(
  song: SongDto,
  { canManage = false, restore = () => json(song) } = {}
) {
  let songs = [song]
  const requests = stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: { id: "u" },
        memberships: [{ workspaceId: "w", memberId: AN, parts: [] }],
      })
    if (request.method === "DELETE") {
      songs = []
      return json({ lineup: [], undoId: "undo" })
    }
    if (pathname.endsWith("/restore")) {
      const answer = restore()
      if (answer.ok) songs = [song]
      return answer
    }
    if (pathname.endsWith("/songs")) return json(songs)
    if (pathname.endsWith("/members")) return json(MEMBERS)
    if (pathname.endsWith(`/spaces/${song.spaceId}`))
      return json({
        ...aShow(20).space,
        id: song.spaceId,
        canManage,
        lineup: [],
      })
    return json([])
  })
  const router = createMemoryRouter(
    [{ path: "/app/shows/:spaceId/ideas", element: <IdeasPage /> }],
    { initialEntries: [`/app/shows/${song.spaceId}/ideas`] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  await screen.findByRole("link", { name: /Tình Cờ/ })
  return requests
}
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }))
const said = () => screen.findByText("Deleted “Tình Cờ”")

beforeEach(() => {
  store.dispatch(api.util.resetApiState())
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it.each([
  ["has a part", { parts: [{ id: "p", name: "Bass", memberIds: [NGOC] }] }],
  ["likes it", { takes: [liked(NGOC)] }],
])("asks before an idea goes that somebody %s", async (_, changes) => {
  const requests = await open(idea(changes))
  press(/^Delete my idea/)
  const question = await screen.findByRole("dialog", {
    name: "Delete “Tình Cờ”?",
  })
  expect(requests.some((r) => r.method === "DELETE")).toBe(false)
  fireEvent.click(within(question).getByRole("button", { name: "Delete idea" }))
  expect(await said()).toBeVisible()
  // The idea and its menu are gone.
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Song ideas" })).toHaveFocus()
  )
})

it("asks nothing when only the reader likes it, and Undo brings the same song back", async () => {
  const song = idea({ takes: [liked(AN)] })
  const requests = await open(song)
  press(/^Delete my idea/)
  expect(await said()).toBeVisible()
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: /Tình Cờ/ })).toBeNull()
  )
  press("Undo")
  expect(await screen.findByRole("link", { name: /Tình Cờ/ })).toBeVisible()
  const posts = requests.filter((r) => r.method === "POST")
  expect(posts.map((r) => new URL(r.url).pathname)).toEqual([
    `/api/spaces/${song.spaceId}/songs/${song.id}/restore`,
  ])
  expect(await posts[0].json()).toEqual({ undoId: "undo" })
})

it("says why it can't be brought back, and offers no second try", async () => {
  await open(idea({}), {
    restore: () =>
      json(
        { status: 404, code: "x", title: "x", reason: "too-late-to-undo" },
        404
      ),
  })
  press(/^Delete my idea/)
  await said()
  press("Undo")
  expect(await screen.findByText(/can no longer be undone/i)).toBeVisible()
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
})
