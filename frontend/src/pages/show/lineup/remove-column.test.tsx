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
import { Toaster } from "@/components/ui/toast"
import type { RemovePartsInput, SongDto } from "@/contracts/api"
import { aShow } from "@/lib/overview.fixture"
import { aGear } from "@/pages/show/gear/gear.fixture"
import LineupPage from "@/pages/show/lineup/lineup-page"
import { AN, makeSong, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const A: SongDto = makeSong({
  id: "a",
  title: "Tình Cờ",
  parts: [
    { id: "a1", name: "Bass", memberIds: [AN] },
    { id: "a2", name: "Drums", memberIds: [NGOC] },
    { id: "a3", name: "drums", memberIds: [] },
  ],
})
const B: SongDto = makeSong({
  id: "b",
  title: "Quá Lâu",
  parts: [{ id: "b1", name: "Drúms", memberIds: [] }],
})
const SID = A.spaceId
let songs: SongDto[]
let songIds: string[]
let canManage: boolean
let daysLeft: number
let refuse: (() => Response) | null
let removals: RemovePartsInput["parts"][]
let undone: unknown[]

beforeEach(() => {
  store.dispatch(api.util.resetApiState())
  songs = [A, B]
  songIds = ["a", "b"]
  canManage = true
  daysLeft = 20
  refuse = null
  removals = []
  undone = []
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  // Wide enough for the table.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("min-width"),
    addEventListener() {},
    removeEventListener() {},
  }))
  stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: { id: "u" },
        memberships: [{ workspaceId: "w", memberId: AN, parts: PARTS }],
      })
    if (pathname.endsWith("/parts/remove")) {
      const { parts } = (await request.json()) as RemovePartsInput
      removals.push(parts)
      if (refuse) return refuse()
      takeOut(parts)
      return json({ songs, undoId: "undo" })
    }
    if (pathname.endsWith("/parts/restore")) {
      undone.push(await request.json())
      songs = [A, B].map((song) => ({ ...song, version: 9 }))
      return json(songs)
    }
    if (pathname.endsWith("/songs")) return json(songs)
    if (pathname.endsWith("/members")) return json(MEMBERS)
    if (pathname.endsWith("/gear")) return json(aGear([]))
    if (pathname.endsWith(`/spaces/${SID}`))
      return json({
        ...aShow(daysLeft).space,
        id: SID,
        canManage,
        lineup: [
          { id: "one", name: "Mở màn", songIds: songIds.slice(0, 1) },
          { id: "two", name: "Kết", songIds: songIds.slice(1) },
        ],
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

/** On the server. */
function takeOut(parts: RemovePartsInput["parts"]) {
  songs = songs.map((song) => ({
    ...song,
    parts: song.parts.filter((p) => !parts.some((r) => r.partId === p.id)),
    version: song.version + 1,
  }))
}
/** As when somebody else has changed something. */
const reload = (type: "Songs" | "Space") =>
  act(async () => {
    store.dispatch(api.util.invalidateTags([{ type, id: SID }]))
  })

async function open() {
  const router = createMemoryRouter(
    [{ path: "/app/shows/:spaceId/lineup", element: <LineupPage /> }],
    { initialEntries: [`/app/shows/${SID}/lineup`] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  if (!canManage)
    fireEvent.click(await screen.findByRole("button", { name: /table/i }))
  await screen.findByRole("table")
}
const PARTS = ["Bass", "Drums", "Violin", "Cajon"]
const columns = () =>
  screen
    // Also behind an open question.
    .getAllByRole("columnheader", { hidden: true })
    .filter((th) => th.getAttribute("scope") === "col")
    .map((th) => th.textContent)
    .filter((name) => PARTS.includes(name))
const heading = (name: RegExp) => screen.getByRole("button", { name })
const DRUMS = /^Drums: remove from 2 songs$/
async function ask() {
  heading(DRUMS).focus()
  fireEvent.click(heading(DRUMS))
  return screen.findByRole("dialog", { name: "Remove Drums from 2 songs?" })
}
const press = (inside: HTMLElement, name: string) =>
  fireEvent.click(within(inside).getByRole("button", { name }))

async function openViolin() {
  const add = screen.getByRole("button", { name: "Add part" })
  fireEvent.click(add)
  fireEvent.click(await screen.findByRole("menuitem", { name: "Violin" }))
  await waitFor(() => expect(add).toHaveFocus())
}

it("reads the way to remove a part out once, not in every section", async () => {
  await open()
  expect(columns()).toEqual(["Bass", "Drums"])
  expect(screen.getAllByRole("button", { name: DRUMS })).toHaveLength(1)
  const all = screen.getAllByRole("button", { name: DRUMS, hidden: true })
  expect(all.map((button) => button.tabIndex)).toEqual([0, -1])
})

it.each([
  ["members", false, 20],
  ["anybody once the show is over", true, -400],
])("offers nothing to %s", async (_who, manages, days) => {
  canManage = manages
  daysLeft = days
  await open()
  expect(columns()).toEqual(["Bass", "Drums"])
  expect(
    screen.queryByRole("button", { name: /remove from/, hidden: true })
  ).not.toBeInTheDocument()
})

it("closes a column that was only opened at once, and the keyboard goes on beside it", async () => {
  await open()
  await openViolin()
  expect(columns()).toEqual(["Violin", "Bass", "Drums"])
  const close = heading(/^Violin: close this column$/)
  close.focus()
  fireEvent.click(close)
  expect(columns()).toEqual(["Bass", "Drums"])
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  expect(
    await screen.findByText("Closed the column Violin")
  ).toBeInTheDocument()
  await waitFor(() =>
    expect(heading(/^Bass: remove from 1 song$/)).toHaveFocus()
  )
  expect(removals).toEqual([])
})

it("says which songs and who before it removes a part from them, and Undo brings it back", async () => {
  await open()
  const question = await ask()
  expect(
    within(question)
      .getAllByRole("listitem")
      .map((item) => [...item.children].map((part) => part.textContent))
  ).toEqual([
    ["Tình Cờ", "Mỹ Ngọc"],
    ["Quá Lâu", "Nobody yet"],
  ])
  expect(question).toHaveTextContent(
    "“Quá Lâu” has no other part and still counts as short of people."
  )
  press(question, "Remove from 2 songs")
  await waitFor(() => expect(columns()).toEqual(["Bass"]))
  // Both of one name, and the one that is written in another way.
  expect(removals).toEqual([
    [
      { songId: "a", partId: "a2", memberIds: [NGOC] },
      { songId: "a", partId: "a3", memberIds: [] },
      { songId: "b", partId: "b1", memberIds: [] },
    ],
  ])
  await waitFor(() => expect(heading(/^Bass: remove from/)).toHaveFocus())
  expect(await screen.findByText("Removed Drums from 2 songs")).toBeVisible()
  fireEvent.click(screen.getByRole("button", { name: "Undo" }))
  await waitFor(() => expect(columns()).toEqual(["Bass", "Drums"]))
  expect(undone).toEqual([{ undoId: "undo" }])
})

it("names a single song once, and says who is on the part", async () => {
  await open()
  fireEvent.click(heading(/^Bass: remove from 1 song$/))
  const question = await screen.findByRole("dialog", {
    name: "Remove Bass from “Tình Cờ”?",
  })
  expect(within(question).getAllByText(/Tình Cờ/)).toHaveLength(1)
  expect(within(question).queryByRole("listitem")).toBeNull()
  expect(question).toHaveTextContent("On this part: Minh An")
  await act(async () => {
    songs = [{ ...A, parts: [{ ...A.parts[0], memberIds: [] }] }]
    await reload("Songs")
  })
  await waitFor(() =>
    expect(question).toHaveTextContent("Nobody is on this part yet.")
  )
  expect(question).toHaveTextContent(
    "The song has no other part and still counts as short of people."
  )
})

it("removes nothing when the reader keeps it", async () => {
  await open()
  const question = await ask()
  press(question, "Keep it")
  await waitFor(() => expect(question).not.toBeInTheDocument())
  expect(removals).toEqual([])
  expect(columns()).toEqual(["Bass", "Drums"])
  await waitFor(() => expect(heading(DRUMS)).toHaveFocus())
})

it("asks again with the latest when somebody else was faster", async () => {
  await open()
  const question = await ask()
  refuse = () => {
    songs = [A, { ...B, parts: [{ ...B.parts[0], memberIds: [AN] }] }]
    return json({ status: 409, code: "conflict/stale-version" }, 409)
  }
  press(question, "Remove from 2 songs")
  expect(await within(question).findByRole("alert")).toHaveTextContent(
    "Someone has just changed this part, so nothing was removed."
  )
  // The list follows one frame after the message.
  await waitFor(() =>
    expect(within(question).getAllByRole("listitem")[1]).toHaveTextContent(
      "Quá LâuMinh An"
    )
  )
  refuse = null
  press(question, "Remove from 2 songs")
  await waitFor(() => expect(columns()).toEqual(["Bass"]))
  expect(removals[1][2].memberIds).toEqual([AN])
})

it("keeps asking when it could not be saved", async () => {
  await open()
  const question = await ask()
  refuse = () => json({ status: 500, code: "internal" }, 500)
  press(question, "Remove from 2 songs")
  expect(
    await screen.findByText("Couldn't remove Drums from 2 songs.")
  ).toBeVisible()
  expect(question).toBeInTheDocument()
  expect(columns()).toEqual(["Bass", "Drums"])
})

const OFFLINE =
  /^Couldn't .* You're offline\. Try again when you're connected\.$/
const GONE = "No song in the setlist has Drums any more."

it("says without network what did not work, for the removal and for its Undo", async () => {
  await open()
  const question = await ask()
  refuse = () => {
    throw new TypeError("Failed to fetch")
  }
  press(question, "Remove from 2 songs")
  expect(await screen.findByText(OFFLINE)).toHaveTextContent(
    "Couldn't remove Drums from 2 songs."
  )
  refuse = null
  press(question, "Remove from 2 songs")
  const undo = await screen.findByRole("button", { name: "Undo" })
  // It is not true any more.
  await waitFor(() => expect(screen.queryByText(OFFLINE)).toBeNull())
  const online = globalThis.fetch
  vi.stubGlobal("fetch", async () => {
    throw new TypeError("Failed to fetch")
  })
  fireEvent.click(undo)
  expect(await screen.findByText(OFFLINE)).toHaveTextContent(
    "Couldn't bring Drums back."
  )
  vi.stubGlobal("fetch", online)
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await waitFor(() => expect(columns()).toEqual(["Bass", "Drums"]))
})

it("offers Undo also when the answer of the server got lost", async () => {
  await open()
  const question = await ask()
  refuse = () => {
    refuse = null
    takeOut(removals[0])
    throw new TypeError("Failed to fetch")
  }
  press(question, "Remove from 2 songs")
  expect(await screen.findByText("Removed Drums from 2 songs")).toBeVisible()
  // The same request once more: the server knows it again by what it asks for.
  expect(removals).toHaveLength(2)
  expect(removals[1]).toEqual(removals[0])
  expect(columns()).toEqual(["Bass"])
  await waitFor(() => expect(question).not.toBeInTheDocument())
  await waitFor(() => expect(screen.queryByText(OFFLINE)).toBeNull())
  expect(screen.queryByText(GONE)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Undo" }))
  await waitFor(() => expect(columns()).toEqual(["Bass", "Drums"]))
})

it("says only that the part is gone when both answers got lost", async () => {
  await open()
  const question = await ask()
  refuse = () => {
    takeOut(removals[0])
    throw new TypeError("Failed to fetch")
  }
  press(question, "Remove from 2 songs")
  expect(await screen.findByText(GONE)).toBeVisible()
  expect(removals).toHaveLength(2)
  expect(columns()).toEqual(["Bass"])
  await waitFor(() => expect(screen.queryByText(OFFLINE)).toBeNull())
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
})

it("does not ask again by itself while a song still has the part, wherever the song is", async () => {
  await open()
  const question = await ask()
  refuse = () => {
    throw new TypeError("Failed to fetch")
  }
  press(question, "Remove from 2 songs")
  await screen.findByText(OFFLINE)
  press(question, "Keep it")
  refuse = null
  // Both go back to the ideas, with their parts.
  songIds = []
  await reload("Space")
  await screen.findByText("The setlist is empty")
  await reload("Songs")
  expect(removals).toHaveLength(1)
  expect(screen.queryByText(GONE)).toBeNull()
})

it.each([
  ["while the question is open", false],
  ["at the same moment", true],
])(
  "says so when somebody else has removed the part %s",
  async (_when, isAtOnce) => {
    await open()
    const question = await ask()
    const theirs = [...A.parts.slice(1), ...B.parts].map(({ id }) => ({
      songId: "",
      partId: id,
      memberIds: [],
    }))
    if (isAtOnce) {
      refuse = () => {
        takeOut(theirs)
        return json({ status: 409, code: "conflict/stale-version" }, 409)
      }
      press(question, "Remove from 2 songs")
    } else {
      takeOut(theirs)
      await reload("Songs")
    }
    expect(await screen.findByText(GONE)).toBeVisible()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    await waitFor(() => expect(question).not.toBeInTheDocument())
    expect(columns()).toEqual(["Bass"])
    expect(removals).toHaveLength(isAtOnce ? 1 : 0)
  }
)

it("closes the question when the reader is no show admin any more, and it stays closed", async () => {
  await open()
  const question = await ask()
  canManage = false
  await reload("Space")
  await waitFor(() => expect(question).not.toBeInTheDocument())
  canManage = true
  await reload("Space")
  await waitFor(() => expect(heading(DRUMS)).toBeInTheDocument())
  expect(screen.queryByRole("dialog", { name: /^Remove Drums/ })).toBeNull()
})

it("shows the crosses while the pointer is anywhere in a section, not only over the names", async () => {
  await open()
  const cross = heading(DRUMS).querySelector("svg")!
  expect(cross).toHaveClass("opacity-0", "group-hover/section:opacity-75")
  const section = cross.closest<HTMLElement>(".group\\/section")!
  expect(within(section).getByText("Tình Cờ")).toBeInTheDocument()
  expect(within(section).queryByText("Quá Lâu")).toBeNull()
})

it("opens the column again on Undo when it had been opened by hand", async () => {
  songs = [A]
  await open()
  await openViolin()
  songs = [
    { ...A, parts: [...A.parts, { id: "v", name: "Violin", memberIds: [] }] },
  ]
  await reload("Songs")
  fireEvent.click(
    await screen.findByRole("button", { name: "Violin: remove from 1 song" })
  )
  press(
    await screen.findByRole("dialog", {
      name: "Remove Violin from “Tình Cờ”?",
    }),
    "Remove from the song"
  )
  await waitFor(() => expect(columns()).toEqual(["Bass", "Drums"]))
  fireEvent.click(await screen.findByRole("button", { name: "Undo" }))
  await waitFor(() => expect(columns()).toEqual(["Violin", "Bass", "Drums"]))
})
