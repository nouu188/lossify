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
import type { SongDto } from "@/contracts/api"
import {
  PictureDockContext,
  type PictureDockState,
} from "@/features/pictures/dock-context"
import { aShow } from "@/lib/overview.fixture"
import { AN, makeSong, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import SongPage from "@/pages/song/song-page"
import { json, stubApi } from "@/test/api"

let hasSignal = true
const by = (memberId: string) =>
  makeSong({ proposedBy: { memberId, name: "x" } })

const DOCK: PictureDockState = {
  docked: null,
  isDrawn: false,
  setDrawn: () => undefined,
  isColumn: true,
  open: () => undefined,
  change: () => undefined,
  close: () => undefined,
  end: () => undefined,
}

/** An opens the song. */
async function open(
  song: SongDto,
  {
    inSetlist = false,
    runsIt = false,
    dock = null as PictureDockState | null,
  } = {}
) {
  const requests = stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: { id: "u" },
        memberships: [{ workspaceId: "w", memberId: AN, parts: ["Bass"] }],
      })
    if (!hasSignal) throw new TypeError("Failed to fetch")
    if (request.method === "PUT") return json({ ...song, version: 4 })
    if (pathname.endsWith("/songs")) return json([song])
    if (pathname.endsWith("/members")) return json(MEMBERS)
    if (pathname.endsWith(`/spaces/${song.spaceId}`))
      return json({
        ...aShow(20).space,
        id: song.spaceId,
        canManage: runsIt,
        lineup: [{ id: "a", name: "Set", songIds: inSetlist ? [song.id] : [] }],
      })
    return json([])
  })
  const router = createMemoryRouter(
    [{ path: "/app/shows/:spaceId/songs/:songId", element: <SongPage /> }],
    { initialEntries: [`/app/shows/${song.spaceId}/songs/${song.id}`] }
  )
  render(
    <Provider store={store}>
      <PictureDockContext value={dock}>
        <RouterProvider router={router} />
      </PictureDockContext>
      <Toaster />
    </Provider>
  )
  await screen.findByRole("heading", { level: 1, name: song.title })
  await screen.findByRole("link", { name: /Minh An/ })
  return requests
}
const edit = () => screen.queryByRole("button", { name: "Edit" })

beforeEach(() => {
  store.dispatch(api.util.resetApiState())
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
  vi.unstubAllGlobals()
})

it("lets members change an idea that they suggested, except who plays it", async () => {
  const song = by(AN)
  const requests = await open(song)
  fireEvent.click(edit()!)
  const form = within(await screen.findByRole("dialog"))
  expect(form.queryByRole("button", { name: "Add part" })).toBeNull()
  fireEvent.change(form.getByLabelText("Notes"), {
    target: { value: "Slower" },
  })
  fireEvent.click(form.getByRole("button", { name: "Save" }))
  const saved = () => requests.find((r) => r.method === "PUT")
  await waitFor(() => expect(saved()).toBeDefined())
  expect(await saved()!.json()).toMatchObject({
    notes: "Slower",
    parts: song.parts,
  })
})

it("offers it neither for somebody else's idea nor once the song is in the setlist", async () => {
  await open(by(NGOC))
  expect(edit()).toBeNull()
  cleanup()
  store.dispatch(api.util.resetApiState())
  await open(by(AN), { inSetlist: true })
  expect(edit()).toBeNull()
})

it("lets show admins change every song, and who plays it", async () => {
  await open(by(NGOC), { inSetlist: true, runsIt: true })
  fireEvent.click(edit()!)
  const form = within(await screen.findByRole("dialog"))
  expect(form.getByRole("button", { name: "Add part" })).toBeVisible()
})

describe("sheet music", () => {
  const FILE = "https://drive.google.com/file/d/a-sheet-in-google-drive/view"
  const openSheet = { name: /^Open the sheet/ }

  it("opens a file in Google Drive beside the page, and all of it in Drive", async () => {
    const dock = { ...DOCK, open: vi.fn() }
    await open(makeSong({ chartUrl: `${FILE}?usp=sharing` }), { dock })
    const button = screen.getByRole("button", openSheet)
    expect(button).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(button)
    expect(dock.open).toHaveBeenCalledWith(
      expect.objectContaining({ driveId: null }),
      button
    )
    expect(
      screen.getByRole("link", { name: /the whole file in Drive/i })
    ).toHaveAttribute("href", FILE)
  })

  it("closes it with the same button", async () => {
    const song = makeSong({ chartUrl: FILE })
    const dock = {
      ...DOCK,
      close: vi.fn(),
      isDrawn: true,
      docked: {
        spaceId: song.spaceId,
        from: { songId: song.id },
        driveId: null,
        folded: false,
        opened: 1,
      },
    }
    await open(song, { dock })
    const button = screen.getByRole("button", openSheet)
    expect(button).toHaveAttribute("aria-expanded", "true")
    fireEvent.click(button)
    expect(dock.close).toHaveBeenCalled()
  })

  it("leaves every other link as it is", async () => {
    await open(makeSong({ chartUrl: "https://example.org/chords" }))
    expect(screen.queryByRole("button", openSheet)).toBeNull()
    expect(screen.getByRole("link", openSheet)).toHaveAttribute(
      "href",
      "https://example.org/chords"
    )
  })
})

it("offers another try when how ready somebody is was not saved", async () => {
  const requests = await open(
    makeSong({
      takes: [{ memberId: AN, liked: false, readiness: null }],
    } as Partial<SongDto>),
    { inSetlist: true }
  )
  const saves = () => requests.filter((r) => r.method === "PATCH")
  hasSignal = false
  fireEvent.click(await screen.findByRole("radio", { name: /Ready$/ }))
  const again = await screen.findByRole("button", { name: "Try again" })
  hasSignal = true
  fireEvent.click(again)
  await waitFor(() => expect(saves()).toHaveLength(2))
  expect(await saves()[1].json()).toEqual({ readiness: "ready" })
})
