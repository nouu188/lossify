import { cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { DecidePictureInput, HidePictureInput } from "@/contracts/api"
import {
  aFolder,
  anAlbum,
  aSort,
  inFolder,
  picture,
  sorted,
} from "@/pages/show/pictures/pictures.fixture"
import {
  button,
  closeShow,
  dock,
  openShow,
  squares,
  wait,
  type Show,
} from "@/pages/show/pictures/show-with-pictures.fixture"

afterEach(() => {
  cleanup()
  closeShow()
  localStorage.clear()
  document.querySelectorAll("iframe").forEach((frame) => frame.remove())
})

const full = () =>
  document.querySelector<HTMLElement>("[data-slot=picture-full]")
/** The third of five chosen pictures on the whole screen. */
async function look(show: Show = {}, at = 2) {
  const opened = openShow({
    sort: aSort({ seen: 9, chosen: 5, best: 2 }),
    sorted: [
      ...sorted("best", 1, 2),
      ...sorted("choose", 3, 4, 5),
      ...sorted("skip", 6, 7, 8, 9),
    ],
    at: "pictures?album=chosen",
    ...show,
  })
  await wait(100)
  fireEvent.click(squares()[at])
  await wait(50)
  fireEvent.click(within(dock()!).getByRole("button", { name: /^Picture/ }))
  await wait(50)
  return opened
}
const sent = async <Body,>(requests: Request[], end: string) => {
  const last = requests.filter(({ url }) => url.endsWith(end)).at(-1)
  return last && ((await last.clone().json()) as Body)
}
const lists = (requests: Request[]) =>
  requests.filter(({ url }) => url.includes("/sort/pictures?")).length

describe("a picture of a list", () => {
  it("is called after its list, in the dock and on the whole screen", async () => {
    await look()
    expect(dock()).toHaveTextContent("3 of 5")
    expect(full()).toHaveAccessibleName("Chosen pictures")
  })

  it("moves to another list at once, and the page follows afterwards", async () => {
    const { requests, now } = await look()
    expect(button("Chosen")).toHaveAttribute("aria-pressed", "true")
    const before = lists(requests)
    fireEvent.click(button("Skipped"))
    await wait(50)
    expect(button("Skipped")).toHaveAttribute("aria-pressed", "true")
    expect(await sent<DecidePictureInput>(requests, "/decide")).toEqual({
      driveId: picture(3),
      answer: "skip",
    })
    // It stays under the eyes of whoever moved it.
    expect(full()).toHaveTextContent("3 of 5")
    expect(lists(requests)).toBe(before)
    now.sort = aSort({ seen: 9, chosen: 4, best: 2 })
    fireEvent.click(button("Exit full screen"))
    await wait(400)
    expect(squares().map(({ dataset }) => dataset.docks)).toEqual(
      [1, 2, 4, 5].map(picture)
    )
  })

  it("goes back with Undo", async () => {
    const { requests } = await look()
    // Pressed with a mouse neither takes the focus: the arrow keys go on turning the pictures.
    expect(fireEvent.mouseDown(button("Best"))).toBe(false)
    fireEvent.click(button("Best"))
    await wait(50)
    expect(fireEvent.mouseDown(button("Undo"))).toBe(false)
    fireEvent.click(button("Undo"))
    await wait(50)
    expect(button("Chosen")).toHaveAttribute("aria-pressed", "true")
    expect(await sent<DecidePictureInput>(requests, "/decide")).toEqual({
      driveId: picture(3),
      answer: "choose",
    })
  })

  it("stays where it was when the server refuses", async () => {
    const { now } = await look()
    now.refusal = { status: 500, code: "x" }
    // The fixture answers the routes of the sorting before it refuses.
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(JSON.stringify({ status: 500, code: "x", title: "x" }), {
          status: 500,
          headers: { "content-type": "application/json" },
        })
      )
    )
    fireEvent.click(button("Best"))
    await wait(50)
    expect(button("Chosen")).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByText(/Couldn't change it/)).toBeVisible()
  })

  it("leaves every list when it is removed, and comes back", async () => {
    const { requests } = await look()
    fireEvent.click(button("Remove this picture"))
    await wait(50)
    expect(await sent<HidePictureInput>(requests, "/hide")).toEqual({
      driveId: picture(3),
      isHidden: true,
    })
    // The next one comes to its place.
    expect(full()).toHaveTextContent("3 of 4")
    expect(squares()).toHaveLength(4)
    fireEvent.click(button("Undo"))
    await wait(100)
    expect(full()).toHaveTextContent("4 of 5")
    expect(squares()).toHaveLength(5)
  })

  it("can be brought back from the sheet for adding pictures", async () => {
    const { now } = await look()
    fireEvent.click(button("Remove this picture"))
    await wait(50)
    fireEvent.click(button("Exit full screen"))
    await wait(400)
    fireEvent.click(button("Add pictures"))
    const sheet = await screen.findByRole("dialog", { name: "Add pictures" })
    expect(sheet).toHaveTextContent(/1 picture from “Chosen pictures”/)
    fireEvent.click(within(sheet).getByRole("button", { name: /^Undo/ }))
    await wait(100)
    expect(now.hidden.size).toBe(0)
  })

  it("gives members no switch, but a message to whoever can remove it", async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal("navigator", {
      ...navigator,
      onLine: true,
      userAgent: "",
      clipboard: { writeText },
    })
    await look({ canManage: false })
    expect(within(full()!).queryByRole("group")).toBeNull()
    expect(
      screen.queryByRole("button", { name: "Remove this picture" })
    ).toBeNull()
    fireEvent.click(button("Ask to remove this picture"))
    await wait(50)
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining(
        `/app/shows/s/pictures?album=chosen#${picture(3)}`
      )
    )
  })

  it("ends with the result of the sorting", async () => {
    const { now, refresh } = await look()
    now.sort = null
    refresh()
    await wait(400)
    expect(full()).toBeNull()
    expect(dock()).toBeNull()
  })
})

describe("the original", () => {
  const frames = () => [...document.querySelectorAll("iframe")]

  it("is what a computer downloads from the lists", async () => {
    await look()
    fireEvent.click(
      within(full()!).getByRole("button", { name: "Download the original" })
    )
    await wait(50)
    expect(frames().map(({ src }) => src)).toEqual([
      `https://drive.google.com/uc?export=download&id=${picture(3)}`,
    ])
  })

  it("is not offered on a phone", async () => {
    await look({ width: 22 })
    expect(
      screen.queryByRole("button", { name: "Download the original" })
    ).toBeNull()
  })
})

describe("removing from an album", () => {
  it("only takes a picture out of its album while nobody sorts it", async () => {
    const open = async (sort: Show["sort"]) => {
      const opened = openShow({ sort, albums: [anAlbum()] })
      await wait(50)
      fireEvent.click(squares()[0])
      await wait(50)
      fireEvent.click(within(dock()!).getByRole("button", { name: /^Picture/ }))
      await wait(50)
      fireEvent.click(button("Remove this picture"))
      await wait(50)
      return new URL(
        opened.requests.filter(({ method }) => method === "POST").at(-1)!.url
      ).pathname
    }
    expect(await open(null)).toBe("/api/spaces/s/pictures/poster/remove")
    cleanup()
    closeShow()
    expect(await open(aSort())).toBe("/api/spaces/s/pictures/hide")
  })

  it("asks for a picture of a folder with the address of that folder", async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal("navigator", {
      ...navigator,
      onLine: true,
      userAgent: "",
      clipboard: { writeText },
    })
    openShow({
      canManage: false,
      listsFolders: true,
      albums: [aFolder(1)],
      folders: { f1: inFolder("Evening", [1, 2]) },
    })
    await wait(300)
    await wait(300)
    fireEvent.click(squares()[0])
    await wait(50)
    fireEvent.click(within(dock()!).getByRole("button", { name: /^Picture/ }))
    await wait(50)
    fireEvent.click(button("Ask to remove this picture"))
    await wait(50)
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining(`?album=f1#${picture(1)}`)
    )
  })
})
