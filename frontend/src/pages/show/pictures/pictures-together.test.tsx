import { act, cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { aPicture, theirs } from "@/pages/show/pictures/backstage.fixture"
import { anAlbum, aSort, picture } from "@/pages/show/pictures/pictures.fixture"
import {
  button,
  closeShow,
  openShow,
  squares,
  wait,
} from "@/pages/show/pictures/show-with-pictures.fixture"

afterEach(() => {
  cleanup()
  closeShow()
  localStorage.clear()
})

const costumes = () => anAlbum({ id: "costumes", name: "Costumes" })
const row = () => screen.queryByRole("region", { name: "Backstage" })
const sorting = () =>
  screen.queryByRole("heading", { name: "Sort the pictures together" })
const allAlbums = () => screen.queryByRole("link", { name: "All albums" })
/** What is on the page, from top to bottom. */
const page = () => {
  const there: [string, HTMLElement | null | undefined][] = [
    ["gone", screen.queryByText(/^(This album is|Nobody is sorting)/)],
    ["all albums", allAlbums()],
    ["sorting", sorting()],
    ["row", row()],
    ["last time", screen.queryByRole("button", { name: /^Last time here/ })],
    ["whom to ask", screen.queryByText(/ask Tam Lê/)],
    ["backstage", squares().find(({ dataset }) => dataset.docks === "one")],
    ["poster", squares().find(({ dataset }) => dataset.docks === picture(1))],
  ]
  return there
    .flatMap(([name, one]) => (one ? [{ name, one }] : []))
    .sort((a, b) =>
      a.one.compareDocumentPosition(b.one) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1
    )
    .map(({ name }) => name)
}
const full = () =>
  document.querySelector<HTMLElement>("[data-slot=picture-full]")!

describe("albums, a sorting and backstage pictures in one show", () => {
  it("stand below each other in one order, whom to ask directly over the albums", async () => {
    openShow({
      albums: [anAlbum(), costumes()],
      sort: aSort(),
      canManage: false,
      backstage: theirs({
        before: {
          show: "Chào Tân Sinh Viên",
          cover: { ink: "leaf", motif: "rays" },
          pictures: [aPicture("stage", 40 * 24 * 60, { by: null })],
        },
      }),
    })
    await screen.findByText("2 new pictures")
    // The row leads to the backstage pictures, they are not in between.
    expect(page()).toEqual([
      "sorting",
      "row",
      "last time",
      "whom to ask",
      "poster",
    ])
  })

  it("have a page of their own each, and the way back stands over it", async () => {
    const { router } = openShow({
      sort: aSort(),
      canManage: false,
      backstage: theirs(),
    })
    await screen.findByText("2 new pictures")
    const at = async (search: string) => {
      await act(() => router.navigate(`/app/shows/s/pictures${search}`))
      await wait(200)
      return page()
    }
    expect(await at("?album=backstage")).toEqual(["all albums", "backstage"])
    expect(await at("?album=chosen")).toEqual(["all albums", "sorting"])
    // The only album from Drive, but beside it there is more.
    expect(await at("?album=poster")).toEqual([
      "all albums",
      "whom to ask",
      "poster",
    ])
    expect(await at("?album=nobody-knows")).toEqual([
      "gone",
      "sorting",
      "row",
      "whom to ask",
      "poster",
    ])
  })

  it("say that a result is gone, not that a backstage picture is", async () => {
    openShow({ at: "pictures?album=chosen", backstage: theirs() })
    await screen.findByText("2 new pictures")
    expect(
      screen.getByText("Nobody is sorting pictures here any more.")
    ).toBeVisible()
    expect(row()).toBeVisible()
  })
})

describe("a backstage picture on the whole screen", () => {
  const openOne = async (canManage: boolean) => {
    const opened = openShow({
      albums: [anAlbum()],
      sort: aSort(),
      canManage,
      backstage: theirs(),
      at: "pictures?album=backstage",
    })
    await wait(300)
    fireEvent.click(squares()[1])
    await wait(400)
    fireEvent.click(button(/Full screen$/))
    await wait(400)
    return opened
  }
  const buttons = () =>
    within(full())
      .getAllByRole("button")
      .map((one) => one.getAttribute("aria-label") ?? one.textContent)

  it("has one bin, its own, for admins and for members", async () => {
    for (const canManage of [true, false]) {
      await openOne(canManage)
      expect(
        buttons().filter((name) => /delete|remove/i.test(name ?? ""))
      ).toEqual(["Delete this picture"])
      cleanup()
      closeShow()
    }
  })

  it("asks for nothing about the sorting", async () => {
    const { requests } = await openOne(true)
    expect(full()).toHaveTextContent("Minh An, 08:20")
    expect(
      requests.filter(({ url }) => url.endsWith("/pictures/sort"))
    ).toEqual([])
  })
})

it("opens a picture from Drive by its address, and never looks for it among backstage pictures", async () => {
  const album = `pictures?album=backstage#${picture(2)}`
  openShow({ albums: [anAlbum()], backstage: theirs(), at: album })
  await wait(500)
  expect(squares()).toHaveLength(4)
  expect(full()).toBeNull()
  expect(screen.queryByText(/picture is no longer|picture was/i)).toBeNull()
  cleanup()
  closeShow()
  openShow({
    albums: [anAlbum()],
    backstage: theirs(),
    at: `pictures?album=poster#${picture(2)}`,
  })
  await wait(500)
  expect(full()).toHaveTextContent("2 of 4")
})
