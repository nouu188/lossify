import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { songsApi } from "@/app/api/endpoints/songs"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { SetCuesInput, SongCue, SongDto } from "@/contracts/api"
import { MarkParts } from "@/pages/song/practice/mark-parts"
import { AN, makeSong, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"

afterEach(() => {
  cleanup()
  // Every test has a song of its own under the same id.
  act(() => void store.dispatch(songsApi.util.resetApiState()))
  vi.unstubAllGlobals()
})

const cue = (
  id: string,
  label: string,
  atSec: number,
  memberIds: string[] = []
): SongCue => ({ id, label, atSec, memberIds })

const panel = (song: SongDto, now: (() => number) | null = () => 0) => (
  <Provider store={store}>
    <MemoryRouter>
      <MarkParts song={song} members={MEMBERS} meId={AN} now={now} />
      <Toaster />
    </MemoryRouter>
  </Provider>
)

it("offers to put a removed part back, and keeps what others marked since", async () => {
  const verse = cue("verse", "Verse", 15, [NGOC])
  const chorus = cue("chorus", "Chorus", 45)
  const song = makeSong({ cues: [verse] })
  const saved: SetCuesInput["cues"][] = []
  stubApi(async (request) => {
    if (request.method === "GET") return json([song])
    saved.push(((await request.json()) as SetCuesInput).cues)
    return json({ ...song, cues: saved.at(-1) })
  })
  await store.dispatch(songsApi.endpoints.listSongs.initiate(song.spaceId))
  render(panel(song))

  fireEvent.click(screen.getByRole("button", { name: "Remove Verse at 0:15" }))
  const undo = await screen.findByRole("button", { name: "Undo" })
  expect(screen.getByText("Removed “Verse”")).toBeInTheDocument()
  act(() => {
    store.dispatch(
      songsApi.util.updateQueryData(
        "listSongs",
        song.spaceId,
        (songs) => void (songs[0].cues = [chorus])
      )
    )
  })
  fireEvent.click(undo)
  await waitFor(() => expect(saved).toEqual([[], [chorus, verse]]))
})

it("offers and saves the names of the language in use", async () => {
  inVietnamese()
  const song = makeSong({ cues: [cue("a", "Điệp khúc", 45)] })
  const saved: SetCuesInput["cues"][] = []
  stubApi(async (request) => {
    saved.push(((await request.json()) as SetCuesInput).cues)
    return json({ ...song, cues: saved.at(-1) })
  })
  render(panel(song, () => 90))
  expect(
    screen.getByRole("button", { name: "Bỏ Điệp khúc ở 0:45" })
  ).toBeVisible()
  fireEvent.click(screen.getByRole("button", { name: "Điệp khúc" }))
  await waitFor(() =>
    expect(saved.at(-1)?.at(-1)).toEqual({ label: "Điệp khúc 2", atSec: 90 })
  )
})

it("puts several people on a part at once, and keeps them when the next part follows at once", async () => {
  let song = makeSong({
    cues: [cue("verse", "Verse", 15), cue("chorus", "Chorus", 45)],
  })
  stubApi(async (request) => {
    if (request.method === "GET") return json([song])
    const { cues } = (await request.json()) as { cues: SongCue[] }
    song = { ...song, cues }
    return json(song)
  })
  await store.dispatch(songsApi.endpoints.listSongs.initiate(song.spaceId))
  // Without a recording that is open: there is no spot to name, but people can be chosen.
  const { rerender } = render(panel(song, null))
  expect(screen.queryByRole("button", { name: "Solo" })).toBeNull()

  const choose = (part: string, ...names: RegExp[]) => {
    fireEvent.click(
      screen.getByRole("button", { name: `Add people to ${part}` })
    )
    for (const name of names)
      fireEvent.click(screen.getByRole("checkbox", { name }))
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
  }
  choose("Verse at 0:15", /Mỹ Ngọc/, /Minh An/)
  choose("Chorus at 0:45", /Minh An/)
  await waitFor(() =>
    expect(song.cues.map((c) => c.memberIds)).toEqual([[NGOC, AN], [AN]])
  )
  rerender(panel(song, null))
  expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(
    ["0:15Verse Ngọc, An (you)", "0:45Chorus An (you)"]
  )
  expect(
    screen.getByRole("button", { name: "Change who is on Verse at 0:15" })
  ).toBeVisible()
})
