import { cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  aFolder,
  anAlbum,
  aSort,
  files,
  inFolder,
  picture,
  sorted,
  upTo,
} from "@/pages/show/pictures/pictures.fixture"
import {
  button,
  closeShow,
  openShow,
  squares,
  wait,
} from "@/pages/show/pictures/show-with-pictures.fixture"
import { vi as vietnamese } from "@/test/languages"

afterEach(() => {
  cleanup()
  closeShow()
})
const isSolid = (element: HTMLElement) =>
  element.className.includes("bg-primary")
const section = async (name = "Sort the pictures together") => {
  await wait(50)
  return screen.getByRole("region", { name })
}
const bodies = (requests: Request[], method: string) =>
  Promise.all(
    requests
      .filter((request) => request.method === method)
      .map(async (request) => ({
        url: new URL(request.url).pathname,
        body: request.bodyUsed ? null : await request.clone().text(),
      }))
  )
const half = {
  seen: 60,
  chosen: 20,
  best: 3,
  helping: 2,
}
const twenty = [
  ...sorted("best", 1, 2, 3),
  ...sorted("choose", ...upTo(17).map((n) => n + 3)),
]

describe("how it stands", () => {
  it("is not there while nobody sorts", async () => {
    openShow()
    await wait(50)
    expect(
      screen.queryByRole("region", { name: "Sort the pictures together" })
    ).toBeNull()
  })

  it("asks admins to call the others first, and to sort once somebody has begun", async () => {
    const { now, refresh } = openShow({ sort: aSort() })
    const box = within(await section())
    expect(box.getByText(/^100 pictures, /)).toBeVisible()
    expect(isSolid(box.getByRole("button", { name: /request/ }))).toBe(true)
    const go = box.getByRole("link", { name: "Sort pictures" })
    expect(go).toHaveAttribute("href", "/app/shows/s/pictures/sort")
    expect(isSolid(go)).toBe(false)
    // Nothing to look at yet.
    expect(box.queryByRole("group")).toBeNull()
    now.sort = aSort({ seen: 1 })
    now.sorted = sorted("skip", 1)
    refresh()
    await wait(50)
    expect(isSolid(go)).toBe(true)
    expect(isSolid(box.getByRole("button", { name: /request/ }))).toBe(false)
    expect(isSolid(button("Add pictures"))).toBe(false)
  })

  it("gives members the one button, and no list of skipped ones", async () => {
    openShow({ canManage: false, sort: aSort(half), sorted: twenty })
    const box = within(await section())
    expect(isSolid(box.getByRole("link", { name: "Sort pictures" }))).toBe(true)
    expect(box.queryByRole("button", { name: /request|More/ })).toBeNull()
    expect(
      box.getByText("60 of 100 pictures seen, 2 people are sorting.")
    ).toBeVisible()
    expect(
      within(box.getByRole("group"))
        .getAllByRole("button")
        .map(({ textContent }) => textContent)
    ).toEqual(["Chosen 20", "Best 3"])
  })

  it.each([
    ["reading", {}, /Looking for pictures/],
    ["google", {}, /Couldn't read the pictures from Google Drive/],
    ["empty", {}, /no pictures to sort/],
    ["stopped", half, /^Stopped\. 60 of 100/],
    ["done", { seen: 100, chosen: 20, best: 3 }, /100 pictures/],
  ] as const)("says it: %s", async (state, more, words) => {
    openShow({
      canManage: false,
      sort: aSort({ state, ...more }),
      sorted: twenty,
    })
    const isOver = state === "stopped" || state === "done"
    const box = await section(isOver ? "Chosen pictures" : undefined)
    expect(within(box).getByText(words)).toBeVisible()
    if (state !== "reading")
      expect(
        within(box).queryByRole("link", { name: "Sort pictures" })
      ).toBeNull()
  })

  it("tells only admins that Google refuses the key", async () => {
    const sort = aSort({
      state: "google",
      trouble: { kind: "key", albumIds: [] },
    })
    openShow({ sort })
    expect(within(await section()).getByText(/key/)).toBeVisible()
    cleanup()
    closeShow()
    openShow({ sort, canManage: false })
    expect(within(await section()).queryByText(/key/)).toBeNull()
  })

  it("asks again by itself while Google does not answer", async () => {
    const { requests } = openShow({ sort: aSort({ state: "google" }) })
    await section()
    const looks = () =>
      requests.filter(({ url }) => url.includes("look=visit")).length
    const before = looks()
    await wait(61_000)
    expect(looks()).toBe(before + 1)
  })

  it("says whom to ask when what is left is closed", async () => {
    const closed = {
      canManage: false,
      sort: aSort({ state: "closed", seen: 60, chosen: 20 }),
      sorted: twenty,
    }
    openShow({ ...closed, at: "pictures?album=chosen" })
    const box = within(await section())
    expect(box.getByText(/Tam Lê or Chu Lê Đức Anh/)).toBeVisible()
    expect(box.getByRole("button", { name: "Try again" })).toBeVisible()
  })

  it("names the closed album, which says itself how to open it, and looks again at both", async () => {
    const { requests } = openShow({
      listsFolders: true,
      albums: [aFolder(1, { name: "Evening" })],
      folders: { f1: { show: "closed" } },
      sort: aSort({
        state: "closed",
        albumIds: ["f1"],
        trouble: { kind: "closed", albumIds: ["f1"] },
      }),
    })
    const box = within(await section())
    await wait(300)
    expect(box.getByText(/“Evening” can't be opened/)).toBeVisible()
    expect(
      screen.getAllByRole("button", { name: /How to share/ })
    ).toHaveLength(1)
    const looks = () =>
      ["/f1/files", "look=again"].map(
        (what) => requests.filter(({ url }) => url.includes(what)).length
      )
    expect(looks()).toEqual([1, 0])
    fireEvent.click(box.getByRole("button", { name: "Try again" }))
    await wait(100)
    expect(looks()).toEqual([2, 1])
    const album = within(screen.getByRole("region", { name: "Evening" }))
    fireEvent.click(album.getByRole("button", { name: "Try again" }))
    await wait(100)
    expect(looks()).toEqual([3, 2])
  })

  it("tells people how many they still have", async () => {
    openShow({ canManage: false, sort: aSort({ ...half, yours: 37 }) })
    expect(
      within(await section()).getByText("You have 37 pictures left, 2 minutes.")
    ).toBeVisible()
  })

  it("has the message for the editor once there is enough to begin with", async () => {
    openShow({
      sort: aSort({ seen: 90, chosen: 80, best: 60 }),
      sorted: twenty,
      width: 22,
      at: "pictures?only=best",
    })
    const box = within(await section())
    const [message, another] = box.getAllByRole("button", { name: /editor/ })
    expect(message.parentElement).toHaveTextContent(/60 best pictures/)
    expect(another).toBeUndefined()
  })

  it("names the closed album for admins, and nothing for members", async () => {
    const sort = aSort({
      seen: 2,
      trouble: { kind: "closed", albumIds: ["poster"] },
    })
    openShow({ sort })
    expect(within(await section()).getByText(/“Poster”/)).toBeVisible()
    cleanup()
    closeShow()
    openShow({ sort, canManage: false })
    expect(within(await section()).queryByText(/“Poster”/)).toBeNull()
  })

  it("lets in what came later when an admin wants it", async () => {
    const { now } = openShow({
      sort: aSort({ state: "done", seen: 100, waiting: 12, failed: 3 }),
    })
    const box = await section("Chosen pictures")
    expect(
      within(box).getByText(
        "12 new pictures in the folder. 3 pictures didn't load."
      )
    ).toBeVisible()
    fireEvent.click(within(box).getByRole("button", { name: "Sort these too" }))
    await wait(50)
    expect(now.sort?.state).toBe("open")
    expect(
      screen.getByRole("heading", { name: "Sort the pictures together" })
    ).toHaveFocus()
  })
})

describe("the lists", () => {
  it("shows the first twelve, and all of them on a page of their own", async () => {
    const { router } = openShow({ sort: aSort(half), sorted: twenty })
    const box = within(await section())
    expect(box.getAllByRole("button", { name: /^Picture \d/ })).toHaveLength(12)
    fireEvent.click(box.getByRole("link", { name: "See all 20 pictures" }))
    await wait(50)
    expect(router.state.location.search).toBe("?album=chosen")
    expect(squares()).toHaveLength(20)
    expect(screen.queryByRole("heading", { name: "Poster" })).toBeNull()
    fireEvent.click(screen.getByRole("link", { name: "All albums" }))
    await wait(50)
    expect(screen.getByRole("heading", { name: "Poster" })).toBeVisible()
  })

  it("shows two rows on a phone, and goes on with the first one after them", async () => {
    openShow({ sort: aSort(half), sorted: twenty, width: 24 })
    const box = within(await section())
    expect(box.getAllByRole("button", { name: /^Picture \d/ })).toHaveLength(6)
    fireEvent.click(box.getByRole("link", { name: "See all 20 pictures" }))
    await wait(50)
    expect(squares()).toHaveLength(20)
    expect(squares()[6]).toHaveFocus()
  })

  it("does not move under the reader when others go on", async () => {
    const { now, refresh } = openShow({
      sort: aSort({ ...half, chosen: 2, best: 0 }),
      sorted: sorted("choose", 11, 12),
    })
    const box = within(await section())
    expect(box.getAllByRole("button", { name: /^Picture \d/ })).toHaveLength(2)
    now.sort = aSort({ ...half, chosen: 3, best: 0 })
    now.sorted = sorted("choose", 10, 11, 12)
    refresh()
    await wait(50)
    expect(box.getByText("Chosen 3")).toBeVisible()
    expect(box.getAllByRole("button", { name: /^Picture \d/ })).toHaveLength(2)
    const more = box.getByRole("button", { name: /1 more/ })
    // Under the pictures: over them it would push them down.
    expect(
      squares()[0].compareDocumentPosition(more) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    fireEvent.click(more)
    await wait(50)
    expect(box.getAllByRole("button", { name: /^Picture \d/ })).toHaveLength(3)
    expect(document.activeElement).toBe(squares()[0])
  })

  it("has one button under the first twelve, with all there are by now", async () => {
    const { now, refresh } = openShow({ sort: aSort(half), sorted: twenty })
    const box = within(await section())
    now.sort = aSort({ ...half, chosen: 21 })
    now.sorted = [...twenty, ...sorted("choose", 21)]
    refresh()
    await wait(50)
    expect(box.queryByRole("button", { name: /more/ })).toBeNull()
    fireEvent.click(box.getByRole("link", { name: "See all 21 pictures" }))
    await wait(50)
    expect(squares()).toHaveLength(21)
  })

  it("keeps the chosen list in the address", async () => {
    const { router } = openShow({ sort: aSort(half), sorted: twenty })
    const box = within(await section())
    fireEvent.click(box.getByRole("button", { name: "Best 3" }))
    await wait(50)
    expect(router.state.location.search).toBe("?only=best")
    expect(box.getAllByRole("button", { name: /^Picture \d/ })).toHaveLength(3)
  })

  it("shows a member the chosen ones when a link leads to the skipped", async () => {
    openShow({
      canManage: false,
      sort: aSort(half),
      sorted: twenty,
      at: "pictures?album=chosen&only=skipped",
    })
    await wait(50)
    expect(button("Chosen 20")).toHaveAttribute("aria-pressed", "true")
    expect(squares()).toHaveLength(20)
  })

  it("says it when a link leads to a result that was removed", async () => {
    openShow({ at: "pictures?album=chosen" })
    await wait(50)
    expect(
      screen.getByText("Nobody is sorting pictures here any more.")
    ).toBeVisible()
    expect(screen.getByRole("heading", { name: "Poster" })).toBeVisible()
  })

  it("has the message for the editor on a phone, beside the best ones", async () => {
    openShow({ sort: aSort(half), sorted: twenty, width: 22 })
    const box = within(await section())
    const message = () => box.queryByRole("button", { name: /editor/ })
    expect(message()).toBeNull()
    fireEvent.click(box.getByRole("button", { name: "Best 3" }))
    await wait(50)
    expect(message()).not.toBeNull()
  })
})

describe("beginning", () => {
  const many = anAlbum({ files: files(...upTo(120)) })
  const start = "Sort together"

  it("offers it where there is much to do", async () => {
    openShow({
      listsFolders: true,
      albums: [
        many,
        anAlbum({ id: "few", name: "Few" }),
        aFolder(1),
        aFolder(2),
      ],
      folders: {
        f1: inFolder("Evening", [1, 2], { more: true }),
        f2: inFolder("Small", [1, 2]),
      },
    })
    await wait(300)
    await wait(300)
    const has = (name: string) =>
      within(screen.getByRole("region", { name })).queryByRole("button", {
        name: start,
      }) !== null
    expect(["Poster", "Few", "Evening", "Small"].map(has)).toEqual([
      true,
      false,
      true,
      false,
    ])
    // The others have it in their menu.
    fireEvent.click(button("More for Few"))
    await wait(50)
    expect(screen.getByRole("menuitem", { name: start })).toBeVisible()
  })

  it("is nothing for members", async () => {
    openShow({ canManage: false, albums: [many] })
    await wait(50)
    expect(screen.queryByRole("button", { name: start })).toBeNull()
  })

  it("starts for the whole club, and does not store the app's own sentence", async () => {
    const { requests } = openShow({ albums: [many] })
    await wait(50)
    fireEvent.click(button(start))
    await screen.findByRole("dialog")
    expect(button("The whole club")).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(button("Start"))
    await wait(400)
    const [post] = requests.filter(({ method }) => method === "POST")
    expect(new URL(post.url).pathname).toBe("/api/spaces/s/pictures/sort")
    expect(screen.queryByRole("dialog")).toBeNull()
    const heading = within(await section()).getByRole("heading")
    expect(document.activeElement).toBe(heading)
  })

  it("shows what another admin has started a moment before", async () => {
    const { now } = openShow({ albums: [many] })
    await wait(50)
    fireEvent.click(button(start))
    await screen.findByRole("dialog")
    now.sort = aSort({ seen: 7 })
    fireEvent.click(button("Start"))
    await wait(400)
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull()
    expect(within(await section()).getByText(/^7 of 100/)).toBeVisible()
    expect(now.sort.seen).toBe(7)
  })

  it("sends what somebody wrote", async () => {
    const { now } = openShow({ albums: [many] })
    await wait(50)
    fireEvent.click(button(start))
    await screen.findByRole("dialog")
    fireEvent.click(button("People in the show"))
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Only the band" },
    })
    fireEvent.click(button("Start"))
    await wait(400)
    expect(now.sort).toMatchObject({ forClub: false, hint: "Only the band" })
  })

  it("explains what to do with a folder that this server cannot read", async () => {
    openShow({ albums: [aFolder(1)], backstage: { mayAdd: true } })
    await wait(50)
    fireEvent.click(button(/^More for/))
    await wait(50)
    fireEvent.click(screen.getByRole("menuitem", { name: start }))
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent("Lossify can't look into Google Drive")
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull()
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Add pictures" })
    )
    await wait(400)
    expect(screen.getByRole("textbox")).toBeVisible()
    // What to do is said again where they do it.
    expect(screen.getByRole("dialog")).toHaveTextContent(/scroll to the end/)
    // Pictures of the phone go to Backstage, where nobody sorts them.
    expect(screen.getByRole("dialog")).not.toHaveTextContent(/Backstage/)
  })

  it("adds a second album at once, with a way back", async () => {
    const { now } = openShow({
      albums: [anAlbum(), anAlbum({ ...many, id: "b", name: "Evening" })],
      sort: aSort(),
    })
    await wait(50)
    fireEvent.click(button(start))
    await wait(50)
    expect(now.sort?.albumIds).toEqual(["poster", "b"])
    expect(document.activeElement).toBe(button("More for Evening"))
    fireEvent.click(button("Undo"))
    await wait(50)
    expect(now.sort?.albumIds).toEqual(["poster"])
  })

  it("goes on when an album is added to one that was stopped, and back", async () => {
    const { now } = openShow({
      albums: [anAlbum(), anAlbum({ ...many, id: "b", name: "Evening" })],
      sort: aSort({ ...half, state: "stopped" }),
      sorted: twenty,
    })
    await wait(50)
    fireEvent.click(button(start))
    await wait(50)
    expect(now.sort).toMatchObject({
      state: "open",
      albumIds: ["poster", "b"],
    })
    fireEvent.click(button("Undo"))
    await wait(50)
    expect(now.sort).toMatchObject({ state: "stopped", albumIds: ["poster"] })
  })
})

describe("ending", () => {
  it("stops, with a way back", async () => {
    const { now } = openShow({ sort: aSort(half), sorted: twenty })
    await section()
    fireEvent.click(button("More for Sort the pictures together"))
    await wait(50)
    fireEvent.click(screen.getByRole("menuitem", { name: /^Stop/ }))
    await wait(50)
    expect(now.sort?.state).toBe("stopped")
    fireEvent.click(button("Undo"))
    await wait(50)
    expect(now.sort?.state).toBe("open")
  })

  it("asks before the work of everybody is thrown away", async () => {
    const { now } = openShow({
      sort: aSort(half),
      sorted: twenty,
      at: "pictures?album=chosen",
    })
    await section()
    fireEvent.click(button("More for Sort the pictures together"))
    await wait(50)
    fireEvent.click(screen.getByRole("menuitem", { name: /^Remove/ }))
    const dialog = await screen.findByRole("dialog")
    expect(now.sort).not.toBeNull()
    fireEvent.click(within(dialog).getByRole("button", { name: /^Remove/ }))
    await wait(400)
    expect(now.sort).toBeNull()
    // Back on the page with all albums, without a word about a link that leads nowhere.
    expect(screen.queryByText(/Nobody is sorting/)).toBeNull()
    expect(screen.getByRole("heading", { name: "Poster" })).toBeVisible()
  })

  it("asks before an album goes that the others have sorted, and only then", async () => {
    const { requests } = openShow({
      albums: [anAlbum(), anAlbum({ id: "b", name: "Other" })],
      sort: aSort(half),
      sorted: twenty,
    })
    await section()
    fireEvent.click(button("More for Poster"))
    await wait(50)
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove this album" }))
    expect(await screen.findByRole("dialog")).toHaveTextContent(/“Poster”/)
    expect((await bodies(requests, "DELETE")).length).toBe(0)
    fireEvent.click(button("Keep it"))
    await wait(400)
    fireEvent.click(button("More for Other"))
    await wait(50)
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove this album" }))
    await wait(100)
    expect((await bodies(requests, "DELETE")).length).toBe(1)
  })
})

describe("a link to one picture", () => {
  const at = (n: number) => `pictures?album=poster#${picture(n)}`

  it("opens it on the whole screen, and leaves the address clean", async () => {
    const { router } = openShow({ at: at(3) })
    await wait(100)
    expect(
      document.querySelector("[data-slot=picture-full]")
    ).toHaveTextContent("3 of 4")
    expect(router.state.location.hash).toBe("")
  })

  it("says it when the picture is gone", async () => {
    const { router } = openShow({ at: at(9) })
    await wait(100)
    expect(document.querySelector("[data-slot=picture-full]")).toBeNull()
    expect(screen.getByText("This picture is already gone.")).toBeVisible()
    expect(router.state.location.hash).toBe("")
  })
})

it("speaks Vietnamese", () => {
  // The two words on purpose: asking everybody, and doing it.
  expect([vietnamese.pictures.sort.title, vietnamese.pictures.sort.go]).toEqual(
    ["Cùng lọc ảnh", "Lọc ảnh"]
  )
  vi.restoreAllMocks()
})
