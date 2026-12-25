import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import type { SongDto, UpdateSongInput } from "@/contracts/api"
import { CastDialog, type Casting } from "@/pages/show/lineup/cast-dialog"
import { aShow } from "@/pages/show/people/show-api.fixture"
import { AN, makeSong, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const SHOW = aShow({
  lineup: [{ id: "x", name: "Set", songIds: ["a", "b", "c"] }],
})
const song = (id: string, title: string, ...open: string[]) =>
  makeSong({
    id,
    title,
    parts: open.map((name) => ({ id: `${id}-${name}`, name, memberIds: [] })),
  })
const SONGS = [
  song("a", "Tình Cờ", "Vocals", "Bass"),
  song("b", "Quá Lâu", "Bass"),
  song("c", "Về Ăn Cơm", "Vocals"),
]

const saved: UpdateSongInput["parts"][] = []

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup(casting: Casting, start = SONGS, members = MEMBERS) {
  const onClose = vi.fn()
  saved.length = 0
  stubApi(async (request) => {
    const body = (await request.json()) as UpdateSongInput
    saved.push(body.parts)
    return json({ ...start[0], ...body })
  })
  const dialog = (songs: SongDto[]) => (
    <Provider store={store}>
      <MemoryRouter>
        <CastDialog
          casting={casting}
          space={SHOW}
          songs={songs}
          members={members}
          clubParts={["Vocals", "Bass"]}
          meId={null}
          onClose={onClose}
        />
      </MemoryRouter>
    </Provider>
  )
  const view = render(dialog(start))
  return {
    onClose,
    saved,
    change: (songs: SongDto[]) => view.rerender(dialog(songs)),
  }
}
const next = () => screen.queryByRole("button", { name: "Next song" })
const title = () => screen.getByRole("dialog").getAttribute("aria-labelledby")
const heading = () => document.getElementById(title()!)

describe("CastDialog", () => {
  it("goes through the songs one after the other and ends with Done", () => {
    const { onClose } = setup({ songIds: ["a", "b", "c"] })
    expect(heading()).toHaveTextContent("Tình Cờ")
    expect(screen.getByText("Song 1 of 3")).toBeInTheDocument()
    fireEvent.click(next()!)
    expect(heading()).toHaveTextContent("Quá Lâu")
    expect(screen.getByText("Song 2 of 3, Quá Lâu")).toBeInTheDocument()
    // Enter goes on with the first name of every song.
    expect(screen.getByRole("button", { name: /Mỹ Ngọc/ })).toHaveFocus()
    fireEvent.click(next()!)
    expect(screen.getByText("Song 3 of 3")).toBeInTheDocument()
    expect(next()).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it("keeps a song on screen when it is complete", () => {
    const { change } = setup({ songIds: ["a", "b"] })
    change([makeSong({ id: "a", title: "Tình Cờ" }), SONGS[1], SONGS[2]])
    expect(heading()).toHaveTextContent("Tình Cờ")
    expect(screen.getByText("Song 1 of 2")).toBeInTheDocument()
  })

  it("says so when somebody deletes the song, and goes on only when asked", () => {
    const { change } = setup({ songIds: ["a", "b"] })
    change(SONGS.slice(1))
    expect(heading()).toHaveTextContent("“Tình Cờ” was deleted")
    expect(screen.queryByRole("button", { name: /Mỹ Ngọc/ })).toBeNull()
    fireEvent.click(next()!)
    expect(heading()).toHaveTextContent("Quá Lâu")
  })

  it("stays on its song when an earlier one is deleted", () => {
    const { change } = setup({ songIds: ["a", "b", "c"] })
    fireEvent.click(next()!)
    change(SONGS.slice(1))
    expect(heading()).toHaveTextContent("Quá Lâu")
    expect(screen.getByText("Song 1 of 2")).toBeInTheDocument()
  })

  it("puts the empty parts first, and a part that gets its person stays in place", () => {
    const parts = () => screen.getAllByRole("term").map((t) => t.textContent)
    const withBass = (...memberIds: string[]) =>
      makeSong({
        id: "a",
        parts: [
          { id: "v", name: "Vocals", memberIds: [AN] },
          { id: "b", name: "Bass", memberIds },
        ],
      })
    const { change } = setup({ songIds: ["a"] }, [withBass()])
    expect(parts()).toEqual(["Bass", "Vocals"])
    change([withBass(NGOC)])
    expect(parts()).toEqual(["Bass", "Vocals"])
  })

  it("ends with a text for everybody who is new on a part", () => {
    const { onClose, change } = setup({ songIds: ["a", "b"] })
    const done = () =>
      fireEvent.click(screen.getByRole("button", { name: "Done" }))
    const filled = SONGS[0].parts.map((part, i) => ({
      ...part,
      memberIds: [[AN, NGOC][i]],
    }))
    change([{ ...SONGS[0], parts: filled }, SONGS[1]])
    expect(screen.queryByText("Let them know")).toBeNull()
    done()
    expect(onClose).not.toHaveBeenCalled()
    expect(heading()).toHaveTextContent("Let them know")
    expect(screen.getByText("Bass in “Tình Cờ”")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Copy one message for both" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Copy a message for Minh An" })
    ).toBeInTheDocument()
    done()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it("has the texts at hand once the last song is complete", () => {
    const { onClose, change } = setup({ songIds: ["c"] })
    change([
      { ...SONGS[2], parts: [{ ...SONGS[2].parts[0], memberIds: [AN] }] },
    ])
    expect(
      screen.getByRole("button", { name: "Copy a message for Minh An" })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  describe("for somebody who gives their part away", () => {
    const instead = MEMBERS[0]
    const tu = {
      ...MEMBERS[0],
      memberId: "tu",
      name: "Tú",
      capabilities: ["Vocals"],
    }
    const shared = makeSong({
      id: "a",
      title: "Tình Cờ",
      parts: [{ id: "v", name: "Vocals", memberIds: [AN, NGOC] }],
    })

    it("offers who could take over, and closes with the first tap", async () => {
      const { onClose, saved } = setup(
        { songIds: ["a"], instead },
        [shared],
        [...MEMBERS, tu]
      )
      expect(heading()).toHaveTextContent("Replace Minh An")
      expect(screen.getByText("Vocals in “Tình Cờ”")).toBeInTheDocument()
      const tap = screen.getByRole("button", { name: /^Tú/ })
      expect(tap).toHaveFocus()
      expect(
        screen.getByText("Mỹ Ngọc is still on this part.")
      ).toBeInTheDocument()
      fireEvent.click(tap)
      expect(onClose).toHaveBeenCalledOnce()
      await waitFor(() =>
        expect(saved.at(-1)?.[0].memberIds).toEqual([NGOC, "tu"])
      )
    })

    it("takes them off without anybody instead, and shows the whole song on request", async () => {
      const { onClose, saved } = setup({ songIds: ["a"], instead }, [shared])
      expect(
        screen.getByText("Nobody else in this show can do Vocals yet.")
      ).toBeInTheDocument()
      fireEvent.click(
        screen.getByRole("button", { name: "See everyone in this song" })
      )
      expect(heading()).toHaveTextContent("Tình Cờ")
      expect(screen.getByText("Minh An,")).toBeInTheDocument()
      cleanup()
      expect(onClose).not.toHaveBeenCalled()
      setup({ songIds: ["a"], instead }, [shared])
      fireEvent.click(screen.getByRole("button", { name: "No replacement" }))
      await waitFor(() => expect(saved.at(-1)?.[0].memberIds).toEqual([NGOC]))
    })
  })

  it("begins at the part that was tapped, else at the first empty one", () => {
    setup({ songIds: ["a"], part: "Bass" })
    expect(screen.getByRole("button", { name: /Mỹ Ngọc/ })).toHaveFocus()
    cleanup()
    setup({ songIds: ["a"] })
    expect(screen.getByRole("button", { name: /Minh An/ })).toHaveFocus()
  })

  it("has no next song when it was opened for one", () => {
    setup({ songIds: ["a"] })
    expect(next()).not.toBeInTheDocument()
    expect(screen.queryByText(/^Song \d/)).not.toBeInTheDocument()
  })
})
