import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, expect, it, vi } from "vitest"

import { songsApi } from "@/app/api/endpoints/songs"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { SetCuesInput, SongCue } from "@/contracts/api"
import { MarkParts } from "@/pages/song/practice/mark-parts"
import { makeSong } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("offers to put a removed part back, and keeps what others marked since", async () => {
  const verse: SongCue = { id: "verse", label: "Verse", atSec: 15 }
  const chorus: SongCue = { id: "chorus", label: "Chorus", atSec: 45 }
  const song = makeSong({ cues: [verse] })
  const saved: SetCuesInput["cues"][] = []
  stubApi(async (request) => {
    if (request.method === "GET") return json([song])
    saved.push(((await request.json()) as SetCuesInput).cues)
    return json({ ...song, cues: saved.at(-1) })
  })
  await store.dispatch(songsApi.endpoints.listSongs.initiate(song.spaceId))
  render(
    <Provider store={store}>
      <MarkParts song={song} now={() => 0} />
      <Toaster />
    </Provider>
  )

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
  const song = makeSong({ cues: [{ id: "a", label: "Điệp khúc", atSec: 45 }] })
  const saved: SetCuesInput["cues"][] = []
  stubApi(async (request) => {
    saved.push(((await request.json()) as SetCuesInput).cues)
    return json({ ...song, cues: saved.at(-1) })
  })
  render(
    <Provider store={store}>
      <MarkParts song={song} now={() => 90} />
    </Provider>
  )
  expect(
    screen.getByRole("button", { name: "Bỏ Điệp khúc ở 0:45" })
  ).toBeVisible()
  fireEvent.click(screen.getByRole("button", { name: "Điệp khúc" }))
  await waitFor(() =>
    expect(saved.at(-1)?.at(-1)).toEqual({ label: "Điệp khúc 2", atSec: 90 })
  )
})
