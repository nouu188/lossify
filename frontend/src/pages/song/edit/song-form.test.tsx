import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import type { SongDto, UpdateSongInput } from "@/contracts/api"
import { SongForm } from "@/pages/song/edit/song-form"
import { AN, makeSong, MEMBERS, NGOC, VOCAL } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
})

function setup({
  askDiscard = false,
  canCast = true,
  ...changes
}: {
  askDiscard?: boolean
  canCast?: boolean
} & Partial<SongDto> = {}) {
  const song = makeSong(changes)
  const callbacks = {
    onDirtyChange: vi.fn(),
    onSaved: vi.fn(),
    onCancel: vi.fn(),
    onKeepEditing: vi.fn(),
    onDiscard: vi.fn(),
  }
  render(
    <Provider store={store}>
      <MemoryRouter>
        <SongForm
          song={song}
          members={MEMBERS}
          songs={[song]}
          canCast={canCast}
          clubParts={["Vocals", "Bass"]}
          meId={null}
          realTempo={(tapped) => tapped * 2}
          gone={false}
          askDiscard={askDiscard}
          {...callbacks}
        />
      </MemoryRouter>
    </Provider>
  )
  return { song, ...callbacks }
}

/** A server where someone else saves first: each version turns down one attempt, then saving works. */
function stubNewer(...versions: SongDto[]) {
  const saved: UpdateSongInput[] = []
  stubApi(async (request) => {
    if (request.method !== "PUT") return json({}, 404)
    const body = (await request.json()) as UpdateSongInput
    saved.push(body)
    const current = versions.shift()
    if (!current) return json(makeSong(body as Partial<SongDto>))
    return json(
      {
        type: "about:blank",
        title: "Conflict",
        status: 409,
        code: "conflict/stale-version",
        current,
      },
      409
    )
  })
  return saved
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }))

describe("SongForm", () => {
  it("puts only what I changed on top of someone else's version", async () => {
    const newer = makeSong({
      version: 4,
      tone: "Em",
      parts: [{ ...VOCAL, memberIds: [NGOC] }],
    })
    const saved = stubNewer(newer)
    const { onSaved } = setup()
    type("Notes", "Slower")
    save()
    fireEvent.click(
      await screen.findByRole("button", { name: "Keep my changes" })
    )
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saved[1]).toMatchObject({
      version: 4,
      tone: "Em",
      notes: "Slower",
      parts: newer.parts,
    })
  })

  it("shows whoever suggested the song everything but who plays, and sends the parts back as they are", async () => {
    const newer = makeSong({
      version: 4,
      parts: [
        { ...VOCAL, id: AN, name: "Bass", memberIds: [] },
        { ...VOCAL, memberIds: [NGOC] },
      ],
    })
    const saved = stubNewer(newer)
    const { onSaved } = setup({ canCast: false })
    expect(screen.queryByRole("heading", { name: "Parts" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Add part" })).toBeNull()
    type("Notes", "Slower")
    save()
    fireEvent.click(
      await screen.findByRole("button", { name: "Keep my changes" })
    )
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saved[1]).toMatchObject({ notes: "Slower", parts: newer.parts })
  })

  it("does the same when they save again in the meantime", async () => {
    const saved = stubNewer(
      makeSong({ version: 4, tone: "Em" }),
      makeSong({ version: 5, tone: "F", artist: "Bức Tường" })
    )
    const { onSaved } = setup()
    type("Notes", "Slower")
    save()
    fireEvent.click(
      await screen.findByRole("button", { name: "Keep my changes" })
    )
    await waitFor(() => expect(saved).toHaveLength(2))
    fireEvent.click(
      await screen.findByRole("button", { name: "Keep my changes" })
    )
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saved[2]).toMatchObject({
      version: 5,
      tone: "F",
      artist: "Bức Tường",
      notes: "Slower",
    })
  })

  it("says what helps when another song has the name already, and offers no second try", async () => {
    const asked: string[] = []
    stubApi(async (request) => {
      const { title, artist } = (await request.json()) as UpdateSongInput
      asked.push(`${title}, ${artist}`)
      return artist === "Vũ."
        ? json(makeSong({ title, artist }))
        : json(
            {
              status: 409,
              code: "song/duplicate",
              reason: "song/exists",
              values: { title, inLineup: true, proposedBy: null },
            },
            409
          )
    })
    const { onSaved } = setup()
    type("Title", "Lạ Lùng ")
    save()
    const title = screen.getByLabelText("Title")
    await waitFor(() => expect(title).toHaveFocus())
    expect(title).toHaveAccessibleDescription(
      "“Lạ Lùng” is already in the setlist. Change the title or the artist."
    )
    expect(title).toBeInvalid()
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()

    type("Artist", "Vũ.")
    expect(title).not.toHaveAccessibleDescription()
    save()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(asked).toEqual(["Lạ Lùng, Thái Đinh", "Lạ Lùng, Vũ."])
  })

  it("saves a tempo and a time signature, and explains a number that is not a tempo", async () => {
    const saved = stubNewer()
    const { onSaved } = setup()
    type("Tempobeats per minute", "9")
    save()
    expect(
      await screen.findByText("Enter a whole number from 30 to 260")
    ).toBeInTheDocument()
    expect(saved).toEqual([])
    type("Tempobeats per minute", "96")
    fireEvent.click(screen.getByRole("combobox", { name: "Time signature" }))
    const option = await screen.findByRole("option", { name: "6/8" })
    fireEvent.pointerDown(option, { pointerType: "touch" })
    fireEvent.click(option)
    save()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saved).toMatchObject([{ tempo: 96, meter: "6/8" }])
  })

  it("puts a tapped tempo into its field, as fast as the song really is", async () => {
    stubNewer()
    const { onDirtyChange } = setup()
    const tap = screen.getByRole("button", { name: "Tap the beat" })
    for (const at of [1000, 2200, 3400]) {
      const down = new MouseEvent("pointerdown", { bubbles: true })
      Object.defineProperty(down, "timeStamp", { value: at })
      fireEvent(tap, down)
    }
    expect(screen.getByRole("textbox", { name: /^Tempo/ })).toHaveValue("100")
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true))
  })

  it("closes without a request when nothing changed", async () => {
    const saved = stubNewer()
    const { onSaved } = setup()
    save()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saved).toEqual([])
  })

  it("forgets the draft on Discard", () => {
    stubNewer()
    const { onDiscard } = setup({ askDiscard: true })
    type("Notes", "Throw this away")
    expect(window.sessionStorage).toHaveLength(1)
    fireEvent.click(screen.getByRole("button", { name: "Discard" }))
    expect(onDiscard).toHaveBeenCalled()
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("asks for the name of a new part only once someone tried to save it", async () => {
    stubNewer()
    setup()
    type("Length", "nonsense")
    save()
    expect(
      await screen.findByText("Use minutes and seconds, for example 4:05")
    ).toBeInTheDocument()
    type("Length", "4:05")
    fireEvent.click(screen.getByRole("button", { name: "Add part" }))
    await waitFor(() =>
      expect(
        screen.queryByText("Use minutes and seconds, for example 4:05")
      ).not.toBeInTheDocument()
    )
    expect(screen.queryByText("Enter a part name")).not.toBeInTheDocument()
    save()
    expect(await screen.findByText("Enter a part name")).toBeInTheDocument()
  })
})

it("says that the marked parts go with the recording, before it is saved", () => {
  const recordingUrl = "https://youtu.be/dQw4w9WgXcQ"
  const warning = /the marked parts of this song are deleted/
  setup({
    recordingUrl,
    cues: [{ id: "a", label: "Verse", atSec: 15, memberIds: [AN] }],
  })
  const link = screen.getByPlaceholderText(/^YouTube, Spotify/)
  expect(screen.queryByText(warning)).toBeNull()
  fireEvent.change(link, { target: { value: "https://youtu.be/9bZkp7q19f0" } })
  expect(screen.getByText(warning)).toBeInTheDocument()
  fireEvent.change(link, { target: { value: recordingUrl } })
  expect(screen.queryByText(warning)).toBeNull()
})

it("has its labels and errors in Vietnamese, and reads the tempo out in full", async () => {
  inVietnamese()
  setup()
  const tempo = screen.getByLabelText(/^Tempo.*nhịp mỗi phút$/)
  fireEvent.change(tempo, { target: { value: "9999" } })
  fireEvent.blur(tempo)
  expect(
    await screen.findByText("Nhập số nguyên từ 30 đến 260")
  ).toBeInTheDocument()
  const length = screen.getByLabelText("Thời lượng")
  fireEvent.change(length, { target: { value: "abc" } })
  fireEvent.blur(length)
  expect(
    await screen.findByText("Nhập phút và giây, ví dụ 4:05")
  ).toBeInTheDocument()
})
