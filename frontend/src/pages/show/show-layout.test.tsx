import {
  act,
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
import type { SpaceDto } from "@/contracts/api"
import ShowLayout from "@/pages/show/show-layout"
import { json, stubApi } from "@/test/api"

const space = {
  id: "s1",
  workspaceId: "w",
  name: "Tình Ca",
  description: "",
  eventAt: "2027-01-13T12:30:00.000Z",
  venue: "Hội trường A",
  cover: { ink: "lacquer", motif: "rays" },
  version: 1,
  myRole: "member",
  canManage: false,
  lineup: [],
} as unknown as SpaceDto

let shown: SpaceDto

const scrollBy = vi.fn()
/** How far the show's cover reaches into view, and whether the person asked for less motion. */
const screenIs = (headerBottom: number, reducedMotion = false) => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    bottom: headerBottom,
  } as DOMRect)
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: reducedMotion && media.includes("reduced-motion"),
    addEventListener() {},
    removeEventListener() {},
  }))
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal("scrollBy", scrollBy)
  shown = space
  stubApi((request) =>
    request.url.endsWith("/spaces/s1") ? json(shown) : json([])
  )
})
afterEach(() => {
  cleanup()
  scrollBy.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function open(address = "/app/shows/s1/lineup") {
  const router = createMemoryRouter(
    [
      {
        path: "/app/shows/:spaceId",
        element: <ShowLayout />,
        children: [
          { path: "lineup", element: null },
          { path: "lineup/gear", element: null },
          { path: "people", element: null },
        ],
      },
    ],
    { initialEntries: [address] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  const people = await screen.findByRole("link", { name: "People" })
  return {
    router,
    people,
    lineup: screen.getByRole("link", { name: "Setlist" }),
  }
}
const press = (tab: HTMLElement) => act(async () => void fireEvent.click(tab))

it("names the open tab and the show in the page title", async () => {
  const { people } = await open()
  await waitFor(() => expect(document.title).toBe("Setlist, Tình Ca · Lossify"))
  await press(people)
  await waitFor(() => expect(document.title).toBe("People, Tình Ca · Lossify"))
})

it("opens a show at its cover", async () => {
  screenIs(306)
  await open()
  await new Promise(requestAnimationFrame)
  expect(scrollBy).not.toHaveBeenCalled()
})

it("opens a link to a view under the strip of tabs", async () => {
  screenIs(306)
  await open("/app/shows/s1/lineup?todo=unassigned")
  await waitFor(() => expect(scrollBy).toHaveBeenCalledWith(0, 306))
})

it.each([
  ["slides the cover away once", 306, false, "smooth"],
  ["moves at once for people who want less motion", 306, true, "auto"],
  ["starts the next tab at its top further down", -300, false, "auto"],
])("%s", async (_name, bottom, reducedMotion, behavior) => {
  const { people } = await open()
  screenIs(bottom, reducedMotion)
  await press(people)
  expect(scrollBy.mock.calls).toEqual([[{ top: bottom, behavior }]])
})

it("remembers what each tab showed, and clears the open one when it is pressed", async () => {
  const { router, people, lineup } = await open(
    "/app/shows/s1/lineup?todo=unassigned"
  )
  await press(people)
  expect(lineup).toHaveAttribute("href", "/app/shows/s1/lineup?todo=unassigned")
  await press(lineup)
  expect(router.state.location.search).toBe("?todo=unassigned")
  await press(lineup)
  expect(router.state.location.search).toBe("")
  await act(() => router.navigate(-1))
  expect(router.state.location.search).toBe("?todo=unassigned")
})

it("has the things to bring as a second view of the setlist", async () => {
  screenIs(306)
  const { router, people, lineup } = await open("/app/shows/s1/lineup/gear")
  expect(lineup).toHaveAttribute("aria-current", "page")
  await waitFor(() => expect(document.title).toBe("Gear, Tình Ca · Lossify"))
  // A link to it opens under the strip of tabs, as a link to any other view.
  await waitFor(() => expect(scrollBy).toHaveBeenCalledWith(0, 306))
  await press(people)
  expect(lineup).toHaveAttribute("href", "/app/shows/s1/lineup/gear")
  await press(lineup)
  expect(router.state.location.pathname).toBe("/app/shows/s1/lineup/gear")
  // Pressing the open tab leads to its first view, the songs.
  await press(lineup)
  expect(router.state.location.pathname).toBe("/app/shows/s1/lineup")
})

it("has the two ways to use the songs on its cover once there are some, and the pictures afterwards", async () => {
  const cover = async (changes: Partial<SpaceDto>) => {
    cleanup()
    store.dispatch(api.util.resetApiState())
    shown = { ...space, ...changes }
    await open()
    const [poster] = screen.getAllByRole("banner")
    return within(poster)
      .queryAllByRole("link")
      .map((link) => link.textContent)
  }
  const lineup = [{ id: "a", name: "Mở màn", songIds: ["x"] }]
  expect(await cover({})).toEqual([])
  expect(await cover({ lineup })).toEqual(["Stage view", "Print setlist"])
  const eventAt = "2020-01-13T12:30:00.000Z"
  expect(await cover({ eventAt })).toEqual(["Pictures"])
  expect(await cover({ eventAt, lineup })).toEqual([
    "Pictures",
    "Print setlist",
  ])
})
