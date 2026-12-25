import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import {
  aFolder,
  anAlbum,
  fileLink,
  files,
  folder,
  inFolder,
  picture,
  upTo,
} from "@/pages/show/pictures/pictures.fixture"
import {
  asked,
  button,
  closeShow,
  load,
  openShow,
  squares,
  scrollTo,
  wait,
} from "@/pages/show/pictures/show-with-pictures.fixture"
import { vi as vietnamese } from "@/test/languages"
import { marked, unmarked } from "@/test/marks"
import { putTexts } from "@/texts"

afterEach(() => {
  cleanup()
  closeShow()
})
const askedFor = (requests: Request[]) =>
  requests
    .filter(({ url }) => url.endsWith("/files"))
    .map(({ url }) => /pictures\/(.*)\/files/.exec(url)![1])
const heading = (name: string) => screen.findByRole("heading", { name })

describe("who sees what", () => {
  it("lets admins add, and tells them how to begin", async () => {
    openShow({ albums: [] })
    expect(await screen.findByText(/Choose “Add pictures”/)).toBeVisible()
    expect(
      screen.getAllByRole("button", { name: "Add pictures" })
    ).toHaveLength(1)
  })

  it("tells members what will be here", async () => {
    openShow({ albums: [], canManage: false })
    expect(await screen.findByText(/once a show admin adds/)).toBeVisible()
    expect(screen.queryByRole("button")).toBeNull()
    expect(screen.queryByText(/ask Tam Lê/)).toBeNull()
  })

  it("gives members no buttons but whom to ask", async () => {
    openShow({ canManage: false })
    expect(
      await screen.findByText(
        /can't see the pictures, ask Tam Lê or Chu Lê Đức Anh\./
      )
    ).toBeVisible()
    expect(
      screen.queryByRole("button", { name: /Add|More|Options/ })
    ).toBeNull()
    expect(squares()).toHaveLength(4)
  })

  it("says it when the list did not load, and tries again", async () => {
    const { now } = openShow({ listStatus: 429 })
    expect(
      await screen.findByText(/Couldn't load the pictures of this show/)
    ).toBeVisible()
    now.listStatus = 200
    fireEvent.click(button("Try again"))
    expect(await heading("Poster")).toBeVisible()
  })
})

describe("the squares", () => {
  it("are one stop for Tab, and the arrow keys go on from there", async () => {
    openShow({ albums: [anAlbum({ files: files(...upTo(9)) })] })
    await heading("Poster")
    const stops = () =>
      squares()
        .filter(({ tabIndex }) => tabIndex === 0)
        .map((square) => square.getAttribute("aria-label"))
    expect(stops()).toEqual(["Picture 1 of 9"])
    squares()[0].focus()
    fireEvent.keyDown(squares()[0], { key: "ArrowRight" })
    expect(squares()[1]).toHaveFocus()
    expect(stops()).toEqual(["Picture 2 of 9"])
    fireEvent.keyDown(squares()[1], { key: "End" })
    expect(squares()[8]).toHaveFocus()
    fireEvent.keyDown(squares()[8], { key: "ArrowRight" })
    expect(squares()[8]).toHaveFocus()
    fireEvent.keyDown(squares()[8], { key: "Home" })
    expect(squares()[0]).toHaveFocus()
  })

  it("ask for a picture only once they have been near the view for a moment", async () => {
    openShow({
      albums: [anAlbum({ files: files(...upTo(9)) })],
      isFar: (element) => squares().indexOf(element as never) > 2,
    })
    await heading("Poster")
    expect(asked()).toHaveLength(0)
    await wait(200)
    expect(asked()).toHaveLength(3)
    // A jump over all of them.
    scrollTo(() => false)
    await wait(50)
    scrollTo((element) => squares().indexOf(element as never) < 7)
    await wait(200)
    expect(asked().map((square) => square.dataset.docks)).toEqual([
      picture(8),
      picture(9),
    ])
  })

  it("load without the reader's Google account and leave their name to the button", async () => {
    openShow()
    await heading("Poster")
    await wait(200)
    const [square] = asked()
    const img = square.querySelector("img")!
    expect(img.src).toBe(
      `https://lh3.googleusercontent.com/d/${picture(1)}=w400`
    )
    expect(img.crossOrigin).toBe("anonymous")
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer")
    expect(img.alt).toBe("")
  })

  it("ask once more for a picture that failed, and then leave it to the reader", async () => {
    const show = openShow({ lost: [2] })
    await heading("Poster")
    await load(show)
    expect(squares()[1].querySelector("img")).toBeNull()
    expect(squares()[1]).toHaveAccessibleName("Picture 2 of 4")
    await wait(6000)
    await load(show)
    expect(squares()[1]).toHaveAccessibleName("Picture 2, not loaded")
    expect(screen.getByText("1 picture didn't load.")).toBeVisible()
    fireEvent.click(button("Try again"))
    await wait(200)
    expect(squares()[1].querySelector("img")).not.toBeNull()
  })
})

describe("an album", () => {
  const closed = /This album can't be opened yet/

  it("is closed when not one of its pictures can be seen", async () => {
    const show = openShow({ lost: upTo(4) })
    await heading("Poster")
    await load(show)
    expect(screen.queryByText(closed)).toBeNull()
    await wait(6000)
    await load(show)
    expect(screen.getByText(closed)).toBeVisible()
    fireEvent.click(button("How to share in Drive"))
    expect(
      screen.getByText(/Come back here and choose “Try again”/)
    ).toBeVisible()
    expect(
      screen.getByRole("link", { name: "Open the first picture in Drive" })
    ).toHaveAttribute("href", fileLink(1))
  })

  it("tells a member whom to ask when it is closed", async () => {
    openShow({
      canManage: false,
      listsFolders: true,
      albums: [aFolder(1)],
      folders: { f1: { show: "closed" } },
    })
    expect(
      await screen.findByText(/Ask Tam Lê or Chu Lê Đức Anh to share it/)
    ).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "How to share in Drive" })
    ).toBeNull()
  })

  it("shows its first pictures beside others, and all of them alone", async () => {
    const many = anAlbum({
      id: "many",
      name: "Evening",
      files: files(...upTo(30)),
    })
    const { router } = openShow({ albums: [many, anAlbum()] })
    await heading("Evening")
    expect(squares()).toHaveLength(12 + 4)
    fireEvent.click(screen.getByRole("link", { name: "See all 30 pictures" }))
    expect(squares()).toHaveLength(30)
    expect(router.state.location.search).toBe("?album=many")
    expect(screen.queryByRole("heading", { name: "Poster" })).toBeNull()
    // What was pressed is gone. The keyboard goes on with the first picture that is new.
    expect(squares()[12]).toHaveFocus()
    act(() => squares()[12].blur())
    fireEvent.click(screen.getByRole("link", { name: "All albums" }))
    expect(await heading("Poster")).toBeVisible()
    expect(await heading("Pictures")).toHaveFocus()
  })

  it("names no number of pictures where there are videos too", async () => {
    const some = upTo(13).map((n) => ({
      name: `${n}`,
      type: n === 2 ? ("video" as const) : ("image" as const),
    }))
    openShow({
      listsFolders: true,
      albums: [aFolder(1), anAlbum()],
      folders: { f1: inFolder("Evening", some) },
    })
    expect(await screen.findByText("12 pictures, 1 video")).toBeVisible()
    expect(screen.getByRole("link", { name: "See all" })).toBeVisible()
  })

  it("has a number when another one without a name is of the same day", async () => {
    const at = (hour: number) => `2026-12-20T0${hour}:00:00.000Z`
    openShow({
      albums: [
        anAlbum({ id: "c", name: "", createdAt: at(8) }),
        anAlbum({ id: "b", createdAt: at(7) }),
        anAlbum({ id: "a", name: "", createdAt: at(6) }),
        anAlbum({ id: "0", name: "", createdAt: "2026-12-10T06:00:00.000Z" }),
      ],
    })
    await heading("Poster")
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)
    ).toEqual(["Added 20 Dec (2)", "Poster", "Added 20 Dec", "Added 10 Dec"])
  })

  it("has its own words for a folder whose name Google has not said yet", async () => {
    const createdAt = "2026-12-20T07:00:00.000Z"
    openShow({
      listsFolders: true,
      albums: [
        aFolder(3, { createdAt }),
        aFolder(2, { createdAt }),
        anAlbum({ id: "b", name: "", createdAt }),
        aFolder(1, { createdAt }),
      ],
      folders: { f3: inFolder("Evening", [1]), f2: 503, f1: 503 },
    })
    await heading("Evening")
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)
    ).toEqual([
      "Evening",
      "Folder added 20 Dec (2)",
      "Added 20 Dec",
      "Folder added 20 Dec",
    ])
  })

  it("says that it is gone when a link leads to one that is not there", async () => {
    openShow({ at: "pictures?album=gone" })
    expect(await heading("Poster")).toBeVisible()
    expect(screen.getByRole("status")).toHaveTextContent(/album/)
  })

  it("alone and without a name has its menu in the first line", async () => {
    openShow({ albums: [anAlbum({ name: "" })] })
    const menu = await screen.findByRole("button", { name: /Added 20 Dec/ })
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull()
    expect(menu.parentElement).toHaveTextContent("4 pictures")
  })

  it("gets another name in its own place", async () => {
    openShow()
    const album = within(await screen.findByRole("region", { name: "Poster" }))
    // Whatever had the focus before must not get it back while somebody types.
    const add = button("Add pictures")
    act(() => add.focus())
    fireEvent.click(add)
    await screen.findByRole("dialog", { name: "Add pictures" })
    fireEvent.click(button("Cancel"))
    await wait(400)
    fireEvent.click(album.getByRole("button", { name: /for Poster/ }))
    const rename = await screen.findByRole("menuitem", { name: "Rename" })
    // Any pointer comes over it before it presses.
    fireEvent.mouseMove(rename)
    fireEvent.click(rename)
    const field = await screen.findByRole("textbox", { name: "Album name" })
    await waitFor(() => expect(field).toHaveFocus())
    // While the menu goes, nothing else takes it.
    await wait(300)
    expect(field).toHaveFocus()
    fireEvent.change(field, { target: { value: "Poster and tickets" } })
    fireEvent.submit(field)
    expect(await heading("Poster and tickets")).toBeVisible()
    expect(button(/for Poster and tickets/)).toHaveFocus()
  })

  it("is removed at once and comes back with Undo", async () => {
    openShow()
    await heading("Poster")
    fireEvent.click(button(/for Poster/))
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Remove this album" })
    )
    expect(await screen.findByText(/^Removed “Poster”/)).toBeVisible()
    expect(await screen.findByText("No pictures yet")).toBeVisible()
    fireEvent.click(button("Undo"))
    expect(await heading("Poster")).toBeVisible()
  })
})

describe("a folder", () => {
  it("shows Google's own view on a server without a key, and asks for nothing", async () => {
    const { requests } = openShow({ albums: [aFolder(1, { name: "Evening" })] })
    const frame = await screen.findByTitle("Google Drive folder: Evening")
    expect(frame).toHaveAttribute(
      "src",
      "https://drive.google.com/embeddedfolderview?id=folder-in-drive-1#grid"
    )
    // React drops it without a word when it is given as an empty string.
    expect(frame).toHaveAttribute("credentialless")
    expect(frame).toHaveAttribute("referrerpolicy", "no-referrer")
    expect(frame.getAttribute("sandbox")!.split(" ").sort()).toEqual([
      "allow-popups",
      "allow-popups-to-escape-sandbox",
      "allow-scripts",
    ])
    expect(askedFor(requests)).toEqual([])
    expect(button("No pictures here? How to share the folder")).toBeVisible()
  })

  it("shows its pictures, its folders and that there are more", async () => {
    const show = inFolder(
      "Evening",
      [
        1,
        { name: "clip.mp4", type: "video" },
        { name: "running order.pdf", type: "pdf" },
        4,
      ],
      {
        folders: [
          {
            driveId: "backstage-in-drive",
            resourceKey: null,
            name: "Backstage",
          },
        ],
        more: true,
      }
    )
    openShow({
      listsFolders: true,
      albums: [aFolder(1)],
      folders: { f1: show },
    })
    expect(await heading("Evening")).toBeVisible()
    expect(screen.getByText("2 pictures, 1 video, 1 PDF")).toBeVisible()
    expect(squares().map((s) => s.getAttribute("aria-label"))).toEqual([
      "Picture 1 of 4, IMG_2401",
      "Picture 2 of 4, clip, Video",
      "Picture 3 of 4, running order, PDF",
      "Picture 4 of 4, IMG_2404",
    ])
    expect(screen.getByRole("link", { name: /Backstage/ })).toHaveAttribute(
      "href",
      "https://drive.google.com/drive/folders/backstage-in-drive"
    )
    expect(screen.getByText("There are more in Drive.")).toBeVisible()
  })

  it("says when it is empty, and an admin what to do", async () => {
    openShow({
      listsFolders: true,
      albums: [aFolder(1)],
      folders: { f1: inFolder("Evening", []) },
    })
    expect(
      await screen.findByText(
        /no pictures in this folder yet\. Add some in Drive/
      )
    ).toBeVisible()
  })

  it.each([429, 500])(
    "shows Google's view when the answer is %i",
    async (status) => {
      openShow({
        listsFolders: true,
        albums: [aFolder(1)],
        folders: { f1: status },
      })
      expect(
        await screen.findByTitle(/^Google Drive folder/, {}, { timeout: 8000 })
      ).toBeInTheDocument()
    }
  )

  it("waits for its turn: two at a time, and only near the view", async () => {
    const answers = new Map<
      string,
      (view: ReturnType<typeof inFolder>) => void
    >()
    const ids = ["f1", "f2", "f3", "f4"]
    const { requests } = openShow({
      listsFolders: true,
      albums: upTo(4).map((n) => aFolder(n, { name: `Day ${n}` })),
      folders: Object.fromEntries(
        ids.map((id) => [
          id,
          new Promise((resolve) => answers.set(id, resolve)),
        ])
      ),
      isFar: (element) => element.ariaLabel === "Day 4",
    })
    await heading("Day 1")
    await wait(50)
    expect(askedFor(requests)).toEqual(["f1", "f2"])
    answers.get("f2")!(inFolder("x", [1]))
    await wait(50)
    expect(askedFor(requests)).toEqual(["f1", "f2", "f3"])
    answers.get("f1")!(inFolder("x", [1]))
    answers.get("f3")!(inFolder("x", [1]))
    await wait(50)
    expect(askedFor(requests)).toHaveLength(3)
    scrollTo(() => false)
    await wait(50)
    expect(askedFor(requests)).toEqual(ids)
  })

  it("keeps its pictures when nobody can ask Google for a moment", async () => {
    const folders = { f1: inFolder("Evening", [1, 2]) }
    const { requests } = openShow({
      listsFolders: true,
      albums: [aFolder(1)],
      folders,
    })
    await heading("Evening")
    const comeBack = async () => {
      await wait(20 * 60_000)
      fireEvent(document, new Event("visibilitychange"))
      await wait(50)
    }
    folders.f1 = { show: "google" }
    await comeBack()
    expect(askedFor(requests)).toHaveLength(2)
    expect(squares()).toHaveLength(2)
    expect(screen.queryByTitle(/^Google Drive folder/)).toBeNull()
    // That it is closed is an answer about this folder.
    folders.f1 = { show: "closed" }
    await comeBack()
    expect(squares()).toHaveLength(0)
    expect(screen.getByText(/can't be opened yet/)).toBeVisible()
  })

  it("is looked up anew when its link has another key", async () => {
    const folders = { f1: { show: "closed" as const } as never }
    const { now, refresh } = openShow({
      listsFolders: true,
      albums: [aFolder(1)],
      folders,
    })
    await screen.findByText(/can't be opened yet/)
    folders.f1 = inFolder("Evening", [1, 2]) as never
    const link = { driveId: folder(1), resourceKey: "0-new" }
    now.albums = [aFolder(1, { folder: link })]
    refresh()
    expect(await heading("Evening")).toBeVisible()
  })

  it("is looked up again when somebody comes back from Drive", async () => {
    const folders = { f1: { show: "closed" as const } as never }
    const { requests } = openShow({
      listsFolders: true,
      albums: [aFolder(1)],
      folders,
    })
    await screen.findByText(/can't be opened yet/)
    folders.f1 = inFolder("Evening", [1, 2]) as never
    fireEvent(document, new Event("visibilitychange"))
    expect(await heading("Evening")).toBeVisible()
    expect(askedFor(requests)).toHaveLength(2)
    // What was there a moment ago is good enough.
    fireEvent(document, new Event("visibilitychange"))
    await wait(50)
    expect(askedFor(requests)).toHaveLength(2)
  })
})

it("leaves nothing in the code but the names of albums, files and people", async () => {
  act(() => putTexts("vi", marked(vietnamese)))
  openShow({
    listsFolders: true,
    albums: [aFolder(1), anAlbum(), aFolder(2), aFolder(3)],
    folders: {
      f1: inFolder("Đêm diễn", [1], {
        more: true,
        folders: [
          {
            driveId: "backstage-in-drive",
            resourceKey: null,
            name: "Hậu trường",
          },
        ],
      }),
      f2: { show: "closed" },
      f3: { show: "google" },
    },
  })
  await heading("Đêm diễn")
  await wait(100)
  const left = unmarked(document.body).map((text) =>
    text.replace(/^, |,$/g, "")
  )
  expect([...new Set(left)].sort()).toEqual(
    ["Đêm diễn", "Hậu trường", "IMG_2401", "Poster"].sort()
  )
})
