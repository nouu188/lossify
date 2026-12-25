import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react"
import { Link } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  aFolder,
  anAlbum,
  fileLink,
  files,
  inFolder,
  picture,
  upTo,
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
import { makeSong } from "@/pages/song/song.fixture"
import { usePictureDock } from "@/features/pictures/dock-context"

afterEach(() => {
  cleanup()
  closeShow()
})

const PHONE = { width: 24, isPhone: true }
/** Presses the picture with this number. */
async function look(n = 2, show: Show = {}) {
  const opened = openShow(show)
  await waitFor(() => expect(squares().length).toBeGreaterThan(0))
  await wait(200)
  fireEvent.click(squares()[n - 1])
  await wait(50)
  return opened
}
const place = () => dock()?.textContent?.match(/\d+ of \d+/)?.[0]
/** The one button that is the picture. */
const theOne = () =>
  screen.getByRole("button", { name: /^Picture[ ,].*(screen|Drive|again)$/ })
const press = async (key: string) => {
  fireEvent.keyDown(document.activeElement!, { key })
  await wait(50)
}
const full = () =>
  document.querySelector<HTMLElement>('[data-slot="picture-full"]')
const back = async (router: Awaited<ReturnType<typeof look>>["router"]) => {
  await act(() => router.navigate(-1))
  await wait(250)
}
const go = async (
  router: Awaited<ReturnType<typeof look>>["router"],
  to: string
) => {
  await act(() => router.navigate(to))
  await wait(250)
}

describe("one picture beside the page", () => {
  it("has the focus, so that the arrow keys work at once", async () => {
    await look()
    expect(place()).toBe("2 of 4")
    const one = theOne()
    expect(one).toHaveFocus()
    expect(one).toHaveAccessibleName("Picture 2 of 4, Poster. Full screen")
    expect(squares().map((s) => s.getAttribute("aria-current"))).toEqual([
      null,
      "true",
      null,
      null,
    ])
    await press("ArrowRight")
    expect(place()).toBe("3 of 4")
    // The same button: another one would drop the focus.
    expect(theOne()).toBe(one)
    expect(one).toHaveFocus()
    expect(squares()[2]).toHaveAttribute("aria-current", "true")
  })

  it("stops at both ends", async () => {
    await look(4)
    expect(button("Next picture")).toHaveAttribute("aria-disabled", "true")
    await press("ArrowRight")
    expect(place()).toBe("4 of 4")
    fireEvent.click(button("Previous picture"))
    expect(place()).toBe("3 of 4")
  })

  it("keeps the keys from the recording of a song", async () => {
    await look()
    const heard = vi.fn()
    window.addEventListener("keydown", heard)
    await press("ArrowRight")
    window.removeEventListener("keydown", heard)
    expect(heard).not.toHaveBeenCalled()
  })

  it("counts nothing when there is only one", async () => {
    await look(1, { albums: [anAlbum({ files: files(1) })] })
    expect(dock()).toHaveTextContent(/^Picture/)
    expect(place()).toBeUndefined()
    expect(screen.queryByRole("button", { name: "Next picture" })).toBeNull()
  })

  it("closes with Escape and gives the focus back to the picture shown last", async () => {
    await look()
    await press("ArrowRight")
    await press("Escape")
    expect(squares()[2]).toHaveFocus()
    await wait(300)
    expect(dock()).toBeNull()
    expect(squares()[2]).not.toHaveAttribute("aria-current")
  })

  it("loads the sharp picture over the small one, and the next one ahead", async () => {
    const { looked } = await look()
    const sharp = dock()!.querySelector('img[src$="=w1600"]')!
    expect(sharp).toHaveAttribute("crossorigin", "anonymous")
    expect(sharp).toHaveAttribute("referrerpolicy", "no-referrer")
    expect(looked).toEqual([])
    fireEvent.load(sharp)
    expect(looked).toEqual([
      `https://lh3.googleusercontent.com/d/${picture(3)}=w1600`,
    ])
  })

  it("says that a picture is lost, keeps the focus and tries again", async () => {
    await look()
    const lose = () =>
      fireEvent.error(dock()!.querySelector('img[src$="=w1600"]')!)
    lose()
    await wait(1600)
    lose()
    expect(screen.getByRole("alert")).toHaveTextContent(/Couldn't load/)
    expect(theOne()).toHaveFocus()
    expect(theOne()).toHaveAccessibleName("Picture 2, not loaded. Try again")
    fireEvent.click(theOne())
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("opens a video in Drive and says so", async () => {
    const open = vi.fn()
    vi.stubGlobal("open", open)
    await look(1, {
      listsFolders: true,
      albums: [aFolder(1)],
      folders: {
        f1: inFolder("Evening", [{ name: "clip.mp4", type: "video" }, 2]),
      },
    })
    expect(theOne()).toHaveAccessibleName(
      "Picture 1 of 2, clip, Evening. Open the video in Drive"
    )
    fireEvent.click(theOne())
    expect(open).toHaveBeenCalledWith(
      fileLink(1),
      "_blank",
      "noopener,noreferrer"
    )
    expect(full()).toBeNull()
  })
})

describe("full screen", () => {
  it("opens with Enter, turns, and leads back to the picture", async () => {
    const { router } = await look()
    fireEvent.click(theOne())
    await wait(50)
    expect(full()).toHaveAccessibleName("Poster")
    await press("ArrowRight")
    expect(full()).toHaveTextContent("3 of 4")
    await back(router)
    expect(full()).toBeNull()
    expect(place()).toBe("3 of 4")
    expect(theOne()).toHaveFocus()
  })

  it("leaves the page where it was, unless another picture is open now", async () => {
    const { router } = await look()
    const moved = vi.spyOn(Element.prototype, "scrollIntoView")
    fireEvent.click(theOne())
    await wait(50)
    await back(router)
    expect(full()).toBeNull()
    expect(moved).not.toHaveBeenCalled()
    fireEvent.click(theOne())
    await wait(50)
    await press("ArrowRight")
    await back(router)
    expect(moved.mock.contexts).toEqual([squares()[2]])
    moved.mockRestore()
  })

  it("goes on with the next picture when this one is removed", async () => {
    await look(4)
    fireEvent.click(theOne())
    await wait(50)
    fireEvent.click(button("Remove this picture"))
    await wait(100)
    expect(full()).toHaveTextContent("3 of 3")
    expect(screen.getByText(/^Removed 1 picture/)).toBeVisible()
    fireEvent.click(button("Undo"))
    await wait(100)
    expect(full()).toHaveTextContent("3 of 4")
  })

  it("closes everything with the last picture", async () => {
    await look(1, { albums: [anAlbum({ files: files(1) })] })
    fireEvent.click(theOne())
    await wait(50)
    fireEvent.click(button("Remove this picture"))
    await wait(400)
    expect(full()).toBeNull()
    expect(dock()).toBeNull()
    expect(screen.getByText("No pictures yet")).toBeVisible()
  })

  it("lets nobody remove what is not theirs to remove", async () => {
    await look(1, { canManage: false })
    fireEvent.click(theOne())
    await wait(50)
    expect(full()).not.toBeNull()
    expect(
      screen.queryByRole("button", { name: "Remove this picture" })
    ).toBeNull()
  })

  it("hides a picture of a folder, and brings it back", async () => {
    const { requests } = await look(1, {
      listsFolders: true,
      albums: [aFolder(1)],
      folders: { f1: inFolder("Evening", [1, 2]) },
    })
    fireEvent.click(theOne())
    await wait(50)
    expect(full()).toHaveAccessibleName("IMG_2401")
    fireEvent.click(button("Remove this picture"))
    await wait(50)
    expect(full()).toHaveAccessibleName("IMG_2402")
    expect(requests.at(-1)?.url).not.toMatch(/\/remove$/)
    // The folder itself is not asked for again.
    expect(requests.filter(({ url }) => url.endsWith("/files"))).toHaveLength(1)
    fireEvent.click(button("Undo"))
    await wait(100)
    expect(full()).toHaveTextContent("2 of 2")
  })
})

describe("Back", () => {
  it("puts the picture away on a phone and stays on the page", async () => {
    const { router } = await look(2, PHONE)
    await press("ArrowRight")
    await back(router)
    expect(dock()).toBeNull()
    expect(squares()[2]).toHaveFocus()
    expect(router.state.location.pathname).toBe("/app/shows/s/pictures")
    // Forward leads to an entry that means nothing any more.
    await act(() => router.navigate(1))
    await wait(250)
    expect(dock()).toBeNull()
  })

  it("leaves full screen first and the picture afterwards", async () => {
    const { router } = await look(2, PHONE)
    fireEvent.click(theOne())
    await wait(50)
    await back(router)
    expect(full()).toBeNull()
    expect(place()).toBe("2 of 4")
    await back(router)
    expect(dock()).toBeNull()
  })

  it("is not in the way after Close", async () => {
    const { router } = openShow({ ...PHONE, at: "people" })
    await go(router, "/app/shows/s/pictures")
    await wait(200)
    fireEvent.click(squares()[0])
    await wait(50)
    fireEvent.click(button("Close picture"))
    await wait(300)
    expect(dock()).toBeNull()
    await back(router)
    expect(router.state.location.pathname).toBe("/app/shows/s/people")
  })

  it("leaves the page in a wide window, where the picture is a part of it", async () => {
    const { router } = openShow({ at: "people" })
    await go(router, "/app/shows/s/pictures")
    await wait(200)
    fireEvent.click(squares()[0])
    await wait(50)
    await back(router)
    expect(router.state.location.pathname).toBe("/app/shows/s/people")
    expect(place()).toBe("1 of 4")
  })

  it("shares one place on the page with the entry below", async () => {
    const { router } = await look(2, PHONE)
    const { over, by } = router.state.location.state as {
      by: string
      over: { what: string; scrollKey: string }
    }
    expect(by).toBe("view")
    expect(over.what).toBe("dock")
    fireEvent.click(theOne())
    await wait(50)
    expect(router.state.location.state).toMatchObject({
      over: { what: "full", scrollKey: over.scrollKey },
    })
  })
})

describe("from page to page", () => {
  const isFolded = () => dock()!.hasAttribute("data-folded")

  it("folds on another page of the show and stays there", async () => {
    const { router } = await look(2, PHONE)
    expect(isFolded()).toBe(false)
    await go(router, "/app/shows/s/people")
    expect(isFolded()).toBe(true)
    expect(place()).toBe("2 of 4")
    fireEvent.click(button("Expand picture"))
    expect(isFolded()).toBe(false)
  })

  it("does not fold as a column", async () => {
    const { router } = await look()
    await go(router, "/app/shows/s/people")
    expect(isFolded()).toBe(false)
    expect(screen.queryByRole("button", { name: /Collapse|Expand/ })).toBeNull()
  })

  it("unfolds when the same picture is pressed again", async () => {
    await look(2, PHONE)
    fireEvent.click(button("Collapse picture"))
    expect(isFolded()).toBe(true)
    fireEvent.click(squares()[1])
    await wait(50)
    expect(isFolded()).toBe(false)
    expect(theOne()).toHaveFocus()
  })

  it("ends in another show", async () => {
    const { router } = await look()
    await go(router, "/app/shows/another/people")
    expect(dock()).toBeNull()
  })

  it.each([403, 404])("ends when the show answers %i", async (status) => {
    const { now, refresh } = await look()
    now.showStatus = status
    refresh()
    await wait(400)
    expect(dock()).toBeNull()
  })

  it("ends with its album", async () => {
    const { now, refresh } = await look()
    now.albums = [anAlbum({ id: "another", name: "Another" })]
    refresh()
    await wait(400)
    expect(dock()).toBeNull()
    expect(screen.getByRole("heading", { name: "Another" })).toBeVisible()
  })
})

describe("sheet music", () => {
  const song = (id: string, chartUrl: string | null) =>
    makeSong({ id, spaceId: "s", title: `Song ${id}`, chartUrl })
  const songs = [
    song("a", fileLink("a")),
    song("b", fileLink("b")),
    song("c", "https://example.org/c.pdf"),
    song("d", "https://drive.google.com/open?id=a-folder-or-a-file"),
  ]
  function Song() {
    const { open } = usePictureDock()
    return (
      <>
        <button
          onClick={(event) =>
            open(
              { spaceId: "s", from: { songId: "a" }, driveId: null },
              event.currentTarget
            )
          }
        >
          Sheet
        </button>
        <Link to="/app/shows/s/songs/b">Next</Link>
      </>
    )
  }
  const openSheet = async (show: Show = {}) => {
    const opened = openShow({
      songs,
      at: "songs/a",
      pages: [{ path: "/app/shows/:spaceId/songs/:songId", element: <Song /> }],
      ...show,
    })
    fireEvent.click(await screen.findByRole("button", { name: "Sheet" }))
    await wait(100)
    return opened
  }

  it("says that it may have more pages, and where they are", async () => {
    await openSheet()
    expect(dock()).toHaveTextContent(/only the first one is here/)
    for (const link of screen.getAllByRole("link", { name: /in Drive/ }))
      expect(link).toHaveAttribute("href", fileLink("a"))
  })

  it("goes along to the next song and stays as it is", async () => {
    const { router } = await openSheet(PHONE)
    const entries = router.state.location.key
    expect(entries).toBeDefined()
    await go(router, "/app/shows/s/songs/b")
    expect(dock()).toHaveTextContent("Song b")
    expect(dock()).not.toHaveAttribute("data-folded")
    await back(router)
    expect(dock()).toHaveTextContent("Song a")
  })

  it("speaks of its first page only while that is there", async () => {
    await openSheet()
    for (let i = 0; i < 2; i++) {
      fireEvent.error(dock()!.querySelector('img[src$="=w1600"]')!)
      await wait(1600)
    }
    expect(screen.getByRole("alert")).toHaveTextContent(/Couldn't load/)
    expect(dock()).not.toHaveTextContent(/only the first one is here/)
  })

  it.each(["c", "d"])(
    "closes at a song that has none to show: %s",
    async (id) => {
      const { router } = await openSheet()
      await go(router, `/app/shows/s/songs/${id}`)
      expect(dock()).toBeNull()
    }
  )
})

it("says the picture once, after somebody stops turning", async () => {
  await look(1, { albums: [anAlbum({ files: files(...upTo(9)) })] })
  const said = () => dock()!.querySelector('[role="status"], [aria-live]')
  expect(said()).toHaveTextContent("")
  await press("ArrowRight")
  await press("ArrowRight")
  expect(said()).toHaveTextContent("")
  await wait(350)
  expect(said()).toHaveTextContent("Picture 3 of 9")
})
