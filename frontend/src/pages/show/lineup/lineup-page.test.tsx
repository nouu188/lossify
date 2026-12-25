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
import type { GearDto, SongDto } from "@/contracts/api"
import { aShow } from "@/lib/overview.fixture"
import { aGear, aThing, anAmp } from "@/pages/show/gear/gear.fixture"
import LineupPage from "@/pages/show/lineup/lineup-page"
import { AN, makeSong, MEMBERS } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const SONG = makeSong({ title: "Tình Cờ" })
let requests: Request[]
let daysLeft: number
let gear: GearDto
let songs: SongDto[]
let sections: string[]
let canManage: boolean
/** The song is in the setlist, not in the ideas. */
let isIn: boolean
/** How long the songs take, in ms. */
let songsTake: number

beforeEach(() => {
  store.dispatch(api.util.resetApiState())
  songs = [SONG]
  sections = ["Mở màn"]
  canManage = true
  isIn = true
  daysLeft = 20
  gear = aGear([])
  songsTake = 0
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  requests = stubApi(async (request) => {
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
    if (pathname.endsWith("/songs")) {
      if (songsTake) await new Promise((done) => setTimeout(done, songsTake))
      return json(songs)
    }
    if (pathname.endsWith("/members")) return json(MEMBERS)
    if (pathname.endsWith("/gear")) return json(gear)
    if (pathname.endsWith(`/spaces/${SONG.spaceId}`))
      return json({
        ...aShow(daysLeft).space,
        id: SONG.spaceId,
        canManage,
        lineup: sections.map((name, i) => ({
          id: name,
          name,
          songIds: i === 0 && isIn ? [SONG.id] : [],
        })),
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

it("never lets its placeholder only flash", async () => {
  songsTake = 480
  open()
  const place = () => document.querySelector('[data-slot="skeleton"]')
  await waitFor(() => expect(place()).not.toBeNull())
  const since = performance.now()
  expect(screen.queryByText("Tình Cờ")).toBeNull()
  await screen.findByText("Tình Cờ")
  expect(place()).toBeNull()
  expect(performance.now() - since).toBeGreaterThan(250)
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

describe("a setlist without songs", () => {
  const isWide = () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }))
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    )
  }

  it("says it once, with the step that comes first", async () => {
    isWide()
    songs = []
    open()
    expect(await screen.findByText("The setlist is empty")).toBeVisible()
    expect(screen.getAllByRole("button", { name: "Add song" })).toHaveLength(1)
    expect(screen.queryByText(/No songs yet/)).toBeNull()
    expect(screen.queryByText("Mở màn")).toBeNull()
    expect(screen.queryByRole("columnheader")).toBeNull()
    expect(screen.queryByRole("link", { name: /ideas/i })).toBeNull()
  })

  it("leads to the ideas once there are some", async () => {
    isIn = false
    open()
    expect(await screen.findByText(/^1 idea so far/)).toBeVisible()
    expect(
      screen.getByRole("link", { name: "Choose from the ideas" })
    ).toHaveAttribute("href", `/app/shows/${SONG.spaceId}/ideas`)
    expect(screen.getByRole("button", { name: "Add song" })).toBeVisible()
  })

  it("keeps the sections that somebody has planned, without asking to drag what is not there", async () => {
    isWide()
    songs = []
    sections = ["Mở màn", "Acoustic"]
    open()
    expect(await screen.findByText("Acoustic")).toBeVisible()
    expect(screen.getAllByText("No songs yet.")).toHaveLength(2)
    expect(screen.queryByText(/drag one here/)).toBeNull()
  })

  it("speaks of dragging a song only where that is possible", async () => {
    sections = ["Mở màn", "Acoustic"]
    open()
    expect(await screen.findByText("No songs yet.")).toBeVisible()
    cleanup()
    store.dispatch(api.util.resetApiState())
    isWide()
    open()
    expect(
      await screen.findByText("No songs yet. Add a song, or drag one here.")
    ).toBeVisible()
  })

  it("only states it once the show is over", async () => {
    songs = []
    daysLeft = -1
    open()
    expect(await screen.findByText("No setlist")).toBeVisible()
  })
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
