import { act, cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  aFolder,
  anAlbum,
  aSort,
  fileLink,
  files,
  folderLink,
  inFolder,
  upTo,
} from "@/pages/show/pictures/pictures.fixture"
import {
  button,
  closeShow,
  load,
  openShow,
  squares,
  wait,
} from "@/pages/show/pictures/show-with-pictures.fixture"
import { recentRemovals } from "@/pages/show/pictures/recent-removals"

afterEach(() => {
  cleanup()
  closeShow()
})

const sheet = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Add pictures" }))
  // The toast with "Undo" is one too.
  return within(await screen.findByRole("dialog", { name: "Add pictures" }))
}
const paste = (text: string) =>
  fireEvent.change(screen.getByLabelText("Google Drive link"), {
    target: { value: text },
  })
const add = async () => {
  fireEvent.click(button("Add"))
  await wait(50)
}
const sent = async (requests: Request[]) => {
  const post = requests.findLast(
    ({ method, url }) => method === "POST" && url.endsWith("/pictures")
  )
  return JSON.parse(await post!.clone().text()) as unknown
}
/** "Add pictures here", from the menu of an album. */
const openTo = async (album: string) => {
  fireEvent.click(
    await screen.findByRole("button", { name: `More for ${album}` })
  )
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "Add pictures here" })
  )
  await screen.findByRole("dialog", { name: "Add pictures here" })
}
const addTo = async (album: string, text: string) => {
  await openTo(album)
  paste(text)
  await add()
}
const nameField = () => screen.queryByLabelText(/^(Album name|Name of album)/)

describe("the sheet", () => {
  it("adds what a message from the chat holds", async () => {
    const { requests } = openShow({ albums: [], backstage: { mayAdd: true } })
    // Also the way for those who have the pictures on their phone.
    expect((await sheet()).getByText(/go to Backstage/)).toBeVisible()
    expect(button("Add")).toHaveAttribute("aria-disabled", "true")
    paste(`poster nè: ${fileLink(1)}, ${fileLink(2)} cảm ơn!`)
    expect(screen.getByText("2 pictures")).toBeVisible()
    fireEvent.change(nameField()!, { target: { value: "Poster" } })
    await add()
    expect(await sent(requests)).toEqual({
      links: [fileLink(1), fileLink(2)],
      names: ["Poster"],
    })
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("says what it leaves out, and what is there already", async () => {
    openShow({ albums: [aFolder(1)], listsFolders: true, folders: { f1: 429 } })
    await sheet()
    paste(`${folderLink(1)} https://photos.app.goo.gl/x ${folderLink(2)}`)
    expect(screen.getByText("1 folder")).toBeVisible()
    expect(screen.getByText("This folder is already here.")).toBeVisible()
    expect(screen.getByText(/Google Photos/)).toBeVisible()
    expect(screen.queryByText(/link isn't a picture/)).toBeNull()
    // Google knows what a folder is called.
    expect(nameField()).toBeNull()
    expect(screen.queryByText(/Ctrl \+ Alt \+ L/)).toBeNull()
    paste(
      `${fileLink(1)} https://www.example.org/a-very-long/way/to/this/picture.jpg`
    )
    expect(screen.getByText(/^1 link isn't a picture/)).toHaveTextContent(
      /: example\.org\/a-very-long\/way\/to\/this\/pict…$/
    )
    expect(screen.queryByText(/no Google Drive link/)).toBeNull()
    paste("the poster is in our folder")
    expect(screen.getByText(/no Google Drive link/)).toBeVisible()
  })

  it("explains without a key how the pictures of a folder come into Lossify", async () => {
    const { requests } = openShow({ albums: [] })
    await sheet()
    paste(`${folderLink(1)} ${fileLink(1)}`)
    expect(
      screen.getByText("1 folder and 1 picture, in 2 albums")
    ).toBeVisible()
    expect(screen.getByText(/Ctrl \+ Alt \+ L/)).toBeVisible()
    fireEvent.change(
      screen.getByLabelText("Name of album 2 (1 picture), optional"),
      { target: { value: "Costumes" } }
    )
    await add()
    expect(await sent(requests)).toMatchObject({ names: ["", "Costumes"] })
  })

  it("suggests a name only for the pictures of a show that is over", async () => {
    openShow({ albums: [], daysLeft: -2 })
    await sheet()
    paste(fileLink(1))
    expect(nameField()).toHaveValue("Photos of the show")
    cleanup()
    closeShow()
    openShow({ albums: [] })
    await sheet()
    paste(fileLink(1))
    expect(nameField()).toHaveValue("")
  })

  it("keeps what was pasted when the server refuses, and when it is closed", async () => {
    const { now } = openShow({ albums: [] })
    await sheet()
    paste(fileLink(1))
    now.refusal = { status: 400, code: "picture/max" }
    await add()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(screen.getByLabelText("Google Drive link")).toHaveValue(fileLink(1))
    expect(screen.getByRole("alert")).toBeVisible()
    fireEvent.click(button("Cancel"))
    await sheet()
    expect(screen.getByLabelText("Google Drive link")).toHaveValue(fileLink(1))
    now.refusal = null
    await add()
    await sheet()
    expect(screen.getByLabelText("Google Drive link")).toHaveValue("")
  })

  it("brings back what was removed, also after the toast is gone", async () => {
    openShow()
    await screen.findByRole("heading", { name: "Poster" })
    fireEvent.click(button(/for Poster/))
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Remove this album" })
    )
    await screen.findByText("No pictures yet")
    const dialog = await sheet()
    expect(dialog.getByText("Just removed")).toBeVisible()
    fireEvent.click(
      dialog.getByRole("button", { name: "Undo: “Poster”, 4 pictures" })
    )
    await wait(50)
    expect(screen.queryByText("Just removed")).toBeNull()
    expect(squares()).toHaveLength(4)
    expect(recentRemovals("s")).toEqual([])
  })

  it("keeps an Undo for which there is no room, until somebody has made some", async () => {
    const { now } = openShow()
    await screen.findByRole("heading", { name: "Poster" })
    fireEvent.click(button(/for Poster/))
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Remove this album" })
    )
    await screen.findByText("No pictures yet")
    now.refusal = {
      status: 409,
      code: "limit/reached",
      reason: "album/max",
      values: { max: 30 },
    }
    const dialog = await sheet()
    const undo = () => dialog.getByRole("button", { name: /^Undo: “Poster”/ })
    fireEvent.click(undo())
    await wait(50)
    expect(screen.getByText(/30 albums/)).toBeVisible()
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
    now.refusal = null
    fireEvent.click(undo())
    await wait(50)
    expect(squares()).toHaveLength(4)
    expect(recentRemovals("s")).toEqual([])
  })

  it("gives up on an Undo that can never work again", async () => {
    const { now } = openShow()
    await screen.findByRole("heading", { name: "Poster" })
    fireEvent.click(button(/for Poster/))
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Remove this album" })
    )
    await screen.findByText("No pictures yet")
    const dialog = await sheet()
    now.refusal = { status: 404, code: "undo/gone" }
    fireEvent.click(dialog.getByRole("button", { name: /^Undo: “Poster”/ }))
    await wait(50)
    expect(screen.queryByText("Just removed")).toBeNull()
  })
})

describe("the box after adding", () => {
  const box = () => screen.getByText(/^(Pictures|Link) added/).closest("div")!

  it("offers a message for the group once a picture has loaded", async () => {
    const writeText = vi.fn<Clipboard["writeText"]>(() => Promise.resolve())
    openShow()
    vi.stubGlobal("navigator", {
      ...navigator,
      onLine: true,
      clipboard: { writeText },
    })
    await sheet()
    paste(fileLink(91))
    await add()
    expect(box()).toHaveTextContent(/^Pictures added.*Tell everyone/)
    fireEvent.click(button("Copy a message about the pictures"))
    await act(async () => {})
    expect(writeText.mock.calls[0][0]).toMatch(
      /^New pictures: Tình Ca\n2.pictures?\n.*\/pictures\?album=new$|^New pictures: Tình Ca\n.*\/pictures\?album=new$/s
    )
  })

  it("says how to share them when nobody can see them", async () => {
    openShow({ lost: [91, 92] })
    await sheet()
    paste(fileLink(91))
    await add()
    expect(box()).toHaveTextContent("Link added")
    expect(screen.queryByText(/can't be opened yet/)).toBeNull()
    await wait(3100)
    expect(
      screen.getByText("Link added, but the pictures can't be opened yet.")
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: /^Copy a message/ })).toBeNull()
    // The album says how to share it, and tries again.
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
    expect(box()).not.toContainElement(
      screen.queryByRole("button", { name: "How to share in Drive" })
    )
  })

  it("stands in the album that they were added to, and has the focus", async () => {
    const { isLost } = openShow({
      albums: [aFolder(1, { name: "Evening" }), anAlbum()],
      lost: [91, 92],
    })
    await addTo("Poster", fileLink(91))
    await load({ isLost })
    const album = within(screen.getByRole("region", { name: "Poster" }))
    expect(album.getByText("Link added")).toBeVisible()
    await wait(400)
    expect(box().parentElement).toHaveFocus()
    // Its other pictures can be seen, so only the box can say what is wrong with the new ones.
    await wait(3100)
    expect(box()).toHaveTextContent(/can't be opened yet/)
    fireEvent.click(button("How to share in Drive"))
    expect(screen.getByText(/choose “Try again”/)).toBeVisible()
    fireEvent.click(album.getByRole("button", { name: "Try again" }))
    expect(box()).toHaveTextContent(/^Link added/)
    expect(screen.queryByText(/can't be opened yet/)).toBeNull()
  })

  it("says it when a folder has only folders in it", async () => {
    const { now } = openShow({
      albums: [],
      listsFolders: true,
      folders: {
        f1: inFolder("Three evenings", [], {
          folders: [
            { driveId: "one-in-drive", resourceKey: null, name: "One" },
          ],
        }),
      },
    })
    now.adds = [aFolder(1)]
    await sheet()
    paste(folderLink(1))
    await add()
    expect(
      await screen.findByText(/^The pictures are in folders inside this one/)
    ).toBeVisible()
    expect(button("Copy a message about the pictures")).toBeVisible()
  })

  it("lets new folders wait for their turn like the others", async () => {
    const answers = new Map<string, () => void>()
    const later = (n: number) =>
      new Promise<ReturnType<typeof inFolder>>((resolve) =>
        answers.set(`f${n}`, () => resolve(inFolder("x", [1])))
      )
    const { now, requests } = openShow({
      albums: [],
      listsFolders: true,
      folders: Object.fromEntries(upTo(5).map((n) => [`f${n}`, later(n)])),
    })
    now.adds = upTo(5).map((n) => aFolder(n))
    await sheet()
    paste(upTo(5).map(folderLink).join(" "))
    await add()
    const asked = () =>
      requests
        .filter(({ url }) => url.endsWith("/files"))
        .map(({ url }) => /pictures\/(.*)\/files/.exec(url)![1])
    for (const n of upTo(5)) {
      expect(asked()).toEqual(
        upTo(Math.min(n + 1, 5)).map((other) => `f${other}`)
      )
      answers.get(`f${n}`)!()
      await wait(50)
    }
  })

  it("goes with its Undo", async () => {
    openShow({ albums: [] })
    await sheet()
    paste(fileLink(91))
    await add()
    fireEvent.click(button("Undo"))
    await wait(50)
    expect(screen.queryByText("Pictures added")).toBeNull()
    expect(screen.getByText("No pictures yet")).toBeVisible()
  })

  it("has no Undo once people sort the new album", async () => {
    const { now, refresh } = openShow({ albums: [], listsFolders: true })
    now.adds = [anAlbum()]
    await sheet()
    paste(fileLink(1))
    await add()
    now.sort = aSort()
    const inBox = () =>
      within(box().parentElement!).queryByRole("button", { name: "Undo" })
    expect(inBox()).not.toBeNull()
    refresh()
    await wait(50)
    expect(inBox()).toBeNull()
  })

  it("does not come to those who only look", async () => {
    openShow({ canManage: false, albums: [anAlbum({ files: files(1) })] })
    await screen.findByRole("heading", { name: "Poster" })
    expect(screen.queryByText(/added$/)).toBeNull()
  })
})

it("puts more pictures into an album that is there", async () => {
  const { requests } = openShow({
    albums: [anAlbum(), aFolder(1)],
    listsFolders: true,
    folders: { f1: inFolder("Evening", [1]) },
  })
  fireEvent.click(await screen.findByRole("button", { name: /for Evening/ }))
  expect(
    await screen.findByText("Add or remove pictures in the Drive folder.")
  ).toBeVisible()
  expect(
    screen.queryByRole("menuitem", { name: "Add pictures here" })
  ).toBeNull()
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" })
  await wait(50)
  await openTo("Poster")
  paste(`${fileLink(1)} ${fileLink(9)} ${folderLink(2)}`)
  expect(screen.getByText("1 picture is already in this album.")).toBeVisible()
  expect(
    screen.getByText("1 picture into “Poster”, 1 folder as its own album")
  ).toBeVisible()
  expect(nameField()).toBeNull()
  await add()
  expect(await sent(requests)).toMatchObject({
    links: [fileLink(9), folderLink(2)],
    albumId: "poster",
  })
})

it("adds nothing to an album that somebody has removed meanwhile", async () => {
  const { now, refresh, requests } = openShow()
  await openTo("Poster")
  paste(fileLink(9))
  now.albums = []
  refresh()
  await wait(50)
  const dialog = within(
    screen.getByRole("dialog", { name: "Add pictures here" })
  )
  expect(dialog.getByRole("alert")).toBeVisible()
  expect(screen.getByLabelText("Google Drive link")).toHaveValue(fileLink(9))
  expect(button("Add")).toHaveAttribute("aria-disabled", "true")
  await add()
  expect(requests.some(({ method }) => method === "POST")).toBe(false)
})

it("closes only the sheet with Back", async () => {
  const { router } = openShow({ at: "people" })
  await act(() => router.navigate("/app/shows/s/pictures"))
  await sheet()
  paste(fileLink(9))
  await act(() => router.navigate(-1))
  await wait(300)
  expect(screen.queryByRole("dialog", { name: "Add pictures" })).toBeNull()
  expect(router.state.location.pathname).toBe("/app/shows/s/pictures")
  await act(() => router.navigate(-1))
  expect(router.state.location.pathname).toBe("/app/shows/s/people")
})
