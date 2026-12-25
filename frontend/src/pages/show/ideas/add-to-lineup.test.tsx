import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { useState } from "react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { LineupSection } from "@/contracts/api"
import { AddToLineup } from "@/pages/show/ideas/add-to-lineup"
import { makeSong } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const song = makeSong({ title: "Tình Cờ" })
const sections = [{ id: "a", name: "Demo", songIds: [] }] as LineupSection[]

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

const inLineupAlready = () =>
  json(
    {
      status: 409,
      code: "song/already-finalized",
      title: "Song already in the lineup",
      detail: "This song is already in the setlist.",
    },
    409
  )

/** The page around the row: it has the lineup, and the row goes when the song is in it. */
function Ideas({ showsRow }: { showsRow: () => boolean }) {
  useGetSpaceQuery(song.spaceId)
  const [, update] = useState(0)
  return (
    <>
      <button onClick={() => update((n) => n + 1)}>Live update</button>
      {showsRow() && <AddToLineup song={song} sections={sections} />}
    </>
  )
}
const open = (showsRow = () => true) =>
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Ideas showsRow={showsRow} />
      </MemoryRouter>
      <Toaster />
    </Provider>
  )
const add = () =>
  act(async () =>
    screen.getByRole("button", { name: /^Add to setlist/ }).click()
  )

it("says that somebody was quicker, loads the lineup and offers nothing to try again", async () => {
  const requests = stubApi((request) =>
    request.method === "GET"
      ? json({ id: song.spaceId, lineup: sections })
      : inLineupAlready()
  )
  const loads = () => requests.filter((r) => r.method === "GET").length
  open()
  await waitFor(() => expect(loads()).toBe(1))
  await add()
  expect(
    await screen.findByText("“Tình Cờ” is already in the setlist.")
  ).toBeVisible()
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
  await waitFor(() => expect(loads()).toBe(2))
})

it("says so too when the row is gone by then", async () => {
  let answer = () => {}
  let isThere = true
  const quicker = new Promise<void>((resolve) => (answer = resolve))
  stubApi(async (request) => {
    if (request.method === "GET")
      return json({ id: song.spaceId, lineup: sections })
    await quicker
    return inLineupAlready()
  })
  open(() => isThere)
  await add()
  isThere = false
  fireEvent.click(screen.getByRole("button", { name: "Live update" }))
  expect(screen.queryByRole("button", { name: /^Add to setlist/ })).toBeNull()
  answer()
  // An error that nobody catches would fail this test file.
  expect(
    await screen.findByText("“Tình Cờ” is already in the setlist.")
  ).toBeVisible()
})

it("says no when the reader has been taken out of the show, not that the song is gone", async () => {
  stubApi((request) =>
    request.method === "GET"
      ? json({ id: song.spaceId, lineup: sections })
      : json(
          { status: 404, code: "x", title: "Not found", reason: "not-found" },
          404
        )
  )
  open()
  await add()
  expect(
    await screen.findByText(
      "This isn't available any more, or you don't have access to it."
    )
  ).toBeVisible()
  expect(screen.queryByText(/just deleted/)).toBeNull()
})
