import { DndContext } from "@dnd-kit/core"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import type { LineupContext } from "@/pages/show/lineup/lineup-context"
import { LineupList } from "@/pages/show/lineup/lineup-list"
import { LineupTable } from "@/pages/show/lineup/lineup-table"
import { buildLineupView } from "@/pages/show/lineup/lineup-view"
import { AN, makeSong, MEMBERS } from "@/pages/song/song.fixture"

const SONGS = [
  makeSong({
    id: "a",
    title: "Về Ăn Cơm",
    parts: [
      { id: "1", name: "Vocals", memberIds: [AN] },
      { id: "2", name: "Bass", memberIds: [] },
      { id: "3", name: "Cajon", memberIds: [] },
    ],
  }),
  makeSong({ id: "b", title: "Quá Lâu" }),
]
const VIEW = buildLineupView(
  [{ id: "main", name: "Main", songIds: ["a", "b"] }],
  SONGS
)

beforeEach(() => {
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
  vi.unstubAllGlobals()
})

function setup(
  lineup: (context: LineupContext) => ReactNode,
  changes: Partial<LineupContext> = {}
) {
  const chooseWhoPlays = vi.fn()
  render(
    <Provider store={store}>
      <MemoryRouter>
        <DndContext>
          {lineup({
            canManage: true,
            isOver: false,
            canDrag: false,
            arranging: false,
            meId: null,
            songs: SONGS,
            addedParts: [],
            members: MEMBERS,
            member: (id) => MEMBERS.find((m) => m.memberId === id),
            songPath: (id) => `/songs/${id}`,
            chooseWhoPlays,
            sectionHeader: (section) => section.name,
            sectionMenu: () => null,
            rowMenu: () => null,
            ...changes,
          })}
        </DndContext>
      </MemoryRouter>
    </Provider>
  )
  return chooseWhoPlays
}

describe("LineupList", () => {
  const list = (context: LineupContext) => (
    <LineupList view={VIEW} context={context} />
  )

  it("opens the cast at the missing part from the row", () => {
    const chooseWhoPlays = setup(list)
    fireEvent.click(
      screen.getByRole("button", {
        name: "Needs Bass, Cajon, choose who plays in Về Ăn Cơm",
      })
    )
    expect(chooseWhoPlays).toHaveBeenCalledExactlyOnceWith(SONGS[0], "Bass")
  })

  it("shows members who is on the song instead", () => {
    setup(list, { canManage: false })
    expect(screen.queryByText(/Needs/)).not.toBeInTheDocument()
    expect(screen.getAllByText("Minh An")).not.toHaveLength(0)
  })

  it("asks for nobody once the show is over, not even show admins", () => {
    setup(list, { isOver: true })
    expect(screen.queryByText(/Needs/)).not.toBeInTheDocument()
    expect(screen.getAllByText("Minh An")).not.toHaveLength(0)
  })
})

describe("LineupTable", () => {
  const columns = (onlyGaps: boolean) => {
    setup((context) => (
      <LineupTable
        view={VIEW}
        columns={["Vocals", "Bass", "Cajon"]}
        onlyGaps={onlyGaps}
        context={context}
      />
    ))
    return screen
      .getAllByRole("columnheader")
      .filter((th) => th.getAttribute("scope") === "col")
      .map((th) => th.textContent)
  }

  it("brings a cell into view on the way through the table, not when its own list closes", () => {
    const comesIntoView = vi.fn()
    Element.prototype.scrollIntoView = comesIntoView
    columns(false)
    const [first, second] = screen
      .getAllByRole("button", { name: /Về Ăn Cơm/ })
      .filter((button) => button.closest("td"))
    // jsdom has no :focus-visible for a focus that a script has given.
    for (const button of [first, second])
      vi.spyOn(button, "matches").mockReturnValue(true)
    act(() => first.focus())
    expect(comesIntoView).not.toHaveBeenCalled()
    act(() => second.focus())
    expect(comesIntoView.mock.contexts).toEqual([second])
    delete (Element.prototype as Partial<Element>).scrollIntoView
  })

  it("shows only the parts somebody is missing on while places are filled", () => {
    expect(columns(true)).toEqual(["Song", "Bass", "Cajon", "Change"])
  })

  it("shows everything otherwise", () => {
    expect(columns(false)).toEqual([
      "Song",
      "Key",
      "Vocals",
      "Bass",
      "Cajon",
      "Ready",
      "Length",
      "Change",
    ])
  })

  it("offers to remove a part from a song only where the song has it", async () => {
    setup((context) => (
      <LineupTable
        view={VIEW}
        columns={["Vocals", "Bass"]}
        onlyGaps={false}
        context={context}
      />
    ))
    const openCell = (name: string) =>
      fireEvent.click(screen.getByRole("button", { name }))
    openCell("Add someone, Bass in Quá Lâu")
    await screen.findByRole("dialog")
    expect(
      screen.queryByRole("button", { name: /Remove this part/ })
    ).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    openCell("Needs someone, Bass in Về Ăn Cơm")
    expect(
      await screen.findByRole("button", { name: /Remove this part/ })
    ).toBeVisible()
  })

  it("names an empty place by what it shows, and only while somebody can still play", () => {
    const table = (context: LineupContext) => (
      <LineupTable
        view={VIEW}
        columns={["Vocals", "Bass"]}
        onlyGaps={false}
        context={context}
      />
    )
    setup(table)
    expect(
      screen.getByRole("button", { name: "Needs someone, Bass in Về Ăn Cơm" })
    ).toBeVisible()
    cleanup()
    setup(table, { isOver: true })
    expect(screen.queryByText("Needs someone")).not.toBeInTheDocument()
    expect(screen.queryByText("Ready")).not.toBeInTheDocument()
    expect(screen.getAllByText("Minh An")).not.toHaveLength(0)
  })
})
