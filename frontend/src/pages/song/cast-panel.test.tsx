import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { songsApi, useListSongsQuery } from "@/app/api/endpoints/songs"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"
import type { SongDto, UpdateSongInput } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { CastPanel } from "@/pages/song/cast-panel"
import { AN, makeSong, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const LINEUP = [{ id: "main", name: "Main", songIds: [makeSong().id] }]

beforeEach(() => {
  vi.spyOn(notify, "undo").mockReturnValue(() => {})
})
afterEach(() => {
  cleanup()
  store.dispatch(songsApi.util.resetApiState())
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function Panel({ sid, canManage }: { sid: string; canManage: boolean }) {
  const { data } = useListSongsQuery(sid)
  return (
    data && (
      <CastPanel
        song={data[0]}
        songs={data}
        members={MEMBERS}
        clubParts={["Vocals", "Bass"]}
        meId={null}
        canManage={canManage}
      />
    )
  )
}

async function setup(canManage: boolean, changes: Partial<SongDto> = {}) {
  let song = makeSong(changes)
  const saved: UpdateSongInput["parts"][] = []
  stubApi(async (request) => {
    if (request.method === "GET")
      return json(
        request.url.endsWith("/songs")
          ? [song]
          : request.url.endsWith("/members")
            ? MEMBERS
            : { id: song.spaceId, lineup: LINEUP }
      )
    const body = (await request.json()) as UpdateSongInput
    saved.push(body.parts)
    song = { ...song, ...body, version: song.version + 1 } as SongDto
    return json(song)
  })
  await store.dispatch(
    spacesApi.endpoints.listSpaceMembers.initiate(song.spaceId)
  )
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Panel sid={song.spaceId} canManage={canManage} />
      </MemoryRouter>
    </Provider>
  )
  await screen.findByRole("heading", { name: "Who plays what" })
  return saved
}

const place = (part: string) =>
  screen.getByRole("group", {
    name: `${part} in Phố Không Em: choose someone`,
  })
const empty = (id: string, name: string) => ({ id, name, memberIds: [] })

describe("CastPanel", () => {
  it("removes exactly the part it was asked for, and the keyboard goes on with the next one", async () => {
    const guitar = (id: string) => ({ id, name: "Guitar", memberIds: [AN] })
    const saved = await setup(true, {
      parts: [guitar("g1"), guitar("g2"), empty("b", "Bass")],
    })
    const removeBy = async (button: HTMLElement) => {
      button.focus()
      fireEvent.click(button)
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Remove this part from the song",
        })
      )
    }
    await removeBy(
      screen.getAllByRole("button", { name: "Change people for Guitar" })[1]
    )
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]?.map((part) => part.id)).toEqual(["g1", "b"])
    // An empty place is what one goes on with, here as after filling one.
    await waitFor(() =>
      expect(place("Bass")).toContainElement(
        document.activeElement as HTMLElement
      )
    )
  })

  it("leaves the keyboard on “Add part” when the last one goes", async () => {
    const saved = await setup(true)
    const change = screen.getByRole("button", {
      name: "Change people for Vocals",
    })
    change.focus()
    fireEvent.click(change)
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Remove this part from the song",
      })
    )
    await waitFor(() => expect(saved).toEqual([[]]))
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add part" })).toHaveFocus()
    )
  })

  it("lets show admins add one of the club's parts to a song with nobody on it", async () => {
    const saved = await setup(true, { parts: [] })
    fireEvent.click(screen.getByRole("button", { name: "Add part" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: "Bass" }))
    await waitFor(() =>
      expect(saved[0]).toEqual([
        { id: expect.any(String), name: "Bass", memberIds: [] },
      ])
    )
    expect(place("Bass")).toBeInTheDocument()
  })

  it("offers only the parts the song does not have yet", async () => {
    await setup(true)
    fireEvent.click(screen.getByRole("button", { name: "Add part" }))
    await screen.findByRole("menuitem", { name: "Bass" })
    expect(
      screen.queryByRole("menuitem", { name: "Vocals" })
    ).not.toBeInTheDocument()
  })

  it("offers members nothing they cannot do", async () => {
    await setup(false, { parts: [empty("b", "Bass")] })
    expect(screen.getByText("Needs someone")).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("leads from a name to everything about that person in the show", async () => {
    await setup(false)
    expect(screen.getByRole("link", { name: /Minh An/ })).toHaveAttribute(
      "href",
      `/app/shows/${makeSong().spaceId}/people?person=${AN}`
    )
  })

  it("puts a suggested person on the part with one tap and goes on to the next empty part", async () => {
    const saved = await setup(true, {
      parts: [empty("b", "Bass"), empty("v", "Vocals")],
    })
    const bass = within(place("Bass"))
    expect(
      bass.getAllByRole("button").map((button) => button.textContent)
    ).toEqual([expect.stringContaining("Mỹ Ngọc"), "Someone else"])
    fireEvent.click(bass.getByRole("button", { name: "Mỹ Ngọc, no songs yet" }))
    expect(
      await screen.findByRole("button", { name: "Change people for Bass" })
    ).toBeInTheDocument()
    expect(
      within(place("Vocals")).getByRole("button", { name: /Minh An/ })
    ).toHaveFocus()
    await waitFor(() => expect(saved[0][0].memberIds).toEqual([NGOC]))
  })

  it("takes a quick tap on the next name, but not the second half of a double click", async () => {
    vi.useFakeTimers({ toFake: ["performance"] })
    try {
      await setup(true, {
        parts: [empty("b", "Bass"), empty("v", "Vocals")],
      })
      fireEvent.click(screen.getByRole("button", { name: /Mỹ Ngọc/ }), {
        detail: 1,
      })
      await screen.findByRole("button", { name: "Change people for Bass" })
      // The next name has moved under the pointer: browsers call this a double click.
      const next = () => screen.getByRole("button", { name: /Minh An/ })
      vi.advanceTimersByTime(150)
      fireEvent.click(next(), { detail: 2 })
      expect(place("Vocals")).toBeInTheDocument()
      vi.advanceTimersByTime(150)
      fireEvent.click(next(), { detail: 2 })
      expect(
        await screen.findByRole("button", { name: "Change people for Vocals" })
      ).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it("offers the names again after undo", async () => {
    const saved = await setup(true, { parts: [empty("b", "Bass")] })
    fireEvent.click(screen.getByRole("button", { name: /Mỹ Ngọc/ }))
    vi.mocked(notify.undo).mock.lastCall![1]()
    expect(
      await screen.findByRole("button", { name: /Mỹ Ngọc/ })
    ).toBeInTheDocument()
    await waitFor(() => expect(saved.at(-1)![0].memberIds).toEqual([]))
  })

  it("says why there is nobody to suggest", async () => {
    await setup(true, {
      parts: [
        empty("d", "Drums"),
        { id: "v", name: "Vocals", memberIds: [AN] },
        empty("b", "Backing vocals"),
      ],
    })
    expect(
      screen.getByText("Nobody in this show can do Drums yet.")
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        "Everyone who can do Backing vocals is already in this song."
      )
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole("button", { name: "Choose someone" })
    ).toHaveLength(2)
  })
})
