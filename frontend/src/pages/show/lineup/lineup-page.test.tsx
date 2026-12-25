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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { GearDto } from "@/contracts/api"
import { aShow } from "@/lib/overview.fixture"
import { aGear, aThing, anAmp } from "@/pages/show/gear/gear.fixture"
import LineupPage from "@/pages/show/lineup/lineup-page"
import { AN, makeSong, MEMBERS } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const SONG = makeSong({ title: "Tình Cờ" })
let requests: Request[]
let daysLeft: number
let gear: GearDto

beforeEach(() => {
  store.dispatch(api.util.resetApiState())
  daysLeft = 20
  gear = aGear([])
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  requests = stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: { id: "u" },
        memberships: [{ workspaceId: "w", memberId: AN, parts: [] }],
      })
    if (request.method === "DELETE")
      return json({
        lineup: [{ id: "a", name: "Mở màn", songIds: [] }],
        undoId: "undo",
      })
    if (pathname.endsWith("/restore")) return json(SONG)
    if (pathname.endsWith("/songs")) return json([SONG])
    if (pathname.endsWith("/members")) return json(MEMBERS)
    if (pathname.endsWith("/gear")) return json(gear)
    if (pathname.endsWith(`/spaces/${SONG.spaceId}`))
      return json({
        ...aShow(daysLeft).space,
        id: SONG.spaceId,
        lineup: [{ id: "a", name: "Mở màn", songIds: [SONG.id] }],
      })
    if (pathname.endsWith("/availability"))
      return json({ from: "", to: "", members: [] })
    return json([])
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = () => {
  const router = createMemoryRouter(
    [{ path: "/app/shows/:spaceId/lineup", element: <LineupPage /> }],
    { initialEntries: [`/app/shows/${SONG.spaceId}/lineup`] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
}
const asked = () => requests.filter((r) => r.url.includes("/availability"))

it("asks for free time while there is something to do, and not once the show is over", async () => {
  open()
  await waitFor(() => expect(asked()).toHaveLength(1))
  cleanup()
  store.dispatch(api.util.resetApiState())
  requests.length = 0
  daysLeft = -400
  open()
  await screen.findByText("Tình Cờ")
  await waitFor(() =>
    expect(requests.some((r) => r.url.endsWith("/rehearsals"))).toBe(true)
  )
  expect(asked()).toHaveLength(0)
})

it("lets a song that was deleted from the setlist come back, and says where it is", async () => {
  open()
  fireEvent.click(await screen.findByRole("button", { name: "Change Tình Cờ" }))
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete song" }))
  const question = await screen.findByRole("dialog")
  expect(question).toHaveTextContent(
    "If you undo this straight away, the song comes back in Ideas."
  )
  fireEvent.click(within(question).getByRole("button", { name: "Delete song" }))
  expect(await screen.findByText("Deleted “Tình Cờ”")).toBeVisible()
  await waitFor(() => expect(question).not.toBeInTheDocument())
  fireEvent.click(screen.getByRole("button", { name: "Undo" }))
  expect(await screen.findByText("“Tình Cờ” is back in Ideas")).toBeVisible()
  const restore = requests.find((r) => r.url.endsWith("/restore"))
  expect(await restore!.json()).toEqual({ undoId: "undo" })
})

describe("the switch to the things to bring", () => {
  const toGear = () => screen.queryByRole("link", { name: "Gear" })

  it("is there before the show, and what nobody brings is one of the things to do", async () => {
    gear = aGear([aThing("Bass"), anAmp()])
    daysLeft = 9
    open()
    await screen.findByText("Tình Cờ")
    expect(toGear()).toHaveAttribute(
      "href",
      `/app/shows/${SONG.spaceId}/lineup/gear`
    )
    expect(screen.getByRole("link", { name: "Songs" })).toHaveAttribute(
      "aria-current",
      "page"
    )
    fireEvent.click(
      await screen.findByRole("button", {
        name: "2 things with nobody to bring them",
      })
    )
    expect(
      screen.getByRole("link", { name: "Choose who brings them" })
    ).toHaveAttribute("href", `/app/shows/${SONG.spaceId}/lineup/gear`)
  })

  it("is not there after a show that never had a list", async () => {
    daysLeft = -2
    open()
    await screen.findByText("Tình Cờ")
    await waitFor(() =>
      expect(requests.some((r) => r.url.endsWith("/gear"))).toBe(true)
    )
    expect(toGear()).toBeNull()
    cleanup()
    store.dispatch(api.util.resetApiState())
    gear = aGear([anAmp()])
    open()
    await waitFor(() => expect(toGear()).toBeVisible())
  })
})
