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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type {
  FreeTimeHelpDto,
  RehearsalDto,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { aShow, at, NOW } from "@/lib/overview.fixture"
import { aHelp } from "@/pages/availability/free-time.fixture"
import {
  FillFreeTimeContext,
  type ToFill,
} from "@/pages/availability/use-fill-free-time"
import PeoplePage from "@/pages/show/people/people-page"
import { makeSong } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

const NAMES = ["An", "Bình", "Chi", "Duy", "Giang", "Hà", "Khoa", "Linh", "Me"]
const id = (name: string) => name.toLowerCase()
const person = (name: string, isAdmin: boolean): SpaceMemberDto => ({
  memberId: id(name),
  name,
  avatarUrl: null,
  capabilities: name === "Linh" ? ["Drums"] : ["Vocals"],
  partsBy: null,
  partsOpen: false,
  role: isAdmin ? "admin" : "member",
  isInvited: false,
})
const song = (songId: string, title: string, ...names: string[]) =>
  makeSong({
    id: songId,
    spaceId: "s",
    title,
    parts: [{ id: `${songId}-v`, name: "Vocals", memberIds: names.map(id) }],
  })
const rehearsal = (names: string[], answered: string[]): RehearsalDto => ({
  id: "r",
  spaceId: "s",
  startsAt: at(2 * DAY),
  endsAt: at(2 * DAY + 2 * HOUR),
  location: "",
  note: "",
  fullCast: false,
  songIds: ["a"],
  calledMemberIds: names.map(id),
  replies: answered.map((name) => ({
    memberId: id(name),
    reply: "yes",
    note: "",
    setBy: null,
  })),
  previous: null,
  changedAt: null,
  again: null,
  canSuggestTime: false,
  updatedBy: null,
  version: 1,
  updatedAt: at(0),
})

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** An, Linh and the reader are on a song; Linh and Chi have not answered; only An has marked free time. */
interface Changes {
  /** Song b has a part without anybody. */
  gaps?: boolean
  noParts?: string[]
  /** How many days until the show. */
  daysLeft?: number
  /** The end of an address that answers with an error. */
  failing?: string
  /** What is different about Linh. */
  linh?: Partial<SpaceMemberDto>
  /** What others have changed in An's free time. */
  anHelp?: FreeTimeHelpDto
  /** Opens the sheet for somebody's free time. */
  fill?: (fill: ToFill) => void
}
function open(
  search = "",
  canManage = true,
  admin = "Me",
  {
    gaps = true,
    noParts = [],
    daysLeft = 20,
    failing,
    linh,
    anHelp,
    fill = () => undefined,
  }: Changes = {}
) {
  const people = NAMES.map((name) => ({
    ...person(name, name === admin),
    ...(noParts.includes(name) && { capabilities: [], partsOpen: true }),
    ...(name === "Linh" && linh),
  }))
  let replies = ["An", "Me"]
  const space: SpaceDto = {
    ...aShow(daysLeft).space,
    id: "s",
    workspaceId: "w",
    canManage,
    lineup: [{ id: "x", name: "Set", songIds: ["a", "b"] }],
  }
  const requests = stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    if (failing && pathname.endsWith(failing))
      return json({ status: 429, code: "x", title: "x" }, 429)
    if (pathname === "/api/me")
      return json({
        user: { id: "u", name: "Me", email: "me@x.org", avatarUrl: null },
        memberships: [
          {
            memberId: "me",
            workspaceId: "w",
            workspaceName: "Lossless",
            role: "member",
            timezone: "Asia/Ho_Chi_Minh",
            capabilities: [],
            partsBy: null,
            parts: ["Vocals", "Drums"],
            managesShows: canManage,
            seesMembers: canManage,
            canInvite: false,
          },
        ],
      })
    if (pathname === "/api/spaces/s") return json(space)
    if (request.method === "PUT") {
      const { parts } = (await request.json()) as Pick<SongDto, "parts">
      return json({ ...song("a", "Tình Cờ"), parts })
    }
    if (request.method === "PATCH") {
      const { role } = (await request.json()) as Pick<SpaceMemberDto, "role">
      const target = people.find((p) => pathname.endsWith(`/${p.memberId}`))!
      target.role = role
      return json(target)
    }
    if (pathname.endsWith("/members")) return json(people)
    if (pathname.endsWith("/songs"))
      return json(
        [
          song("a", "Tình Cờ", "An", "Linh"),
          song("b", "Quá Lâu", "Linh", "Me"),
          song("c", "Nothing yet", "Chi"),
        ].map((s) => ({
          ...s,
          parts:
            gaps && s.id === "b"
              ? [...s.parts, { id: "b-d", name: "Drums", memberIds: [] }]
              : s.parts,
        }))
      )
    if (pathname.endsWith("/rehearsals"))
      return json([rehearsal(["An", "Linh", "Chi", "Me"], replies)])
    if (pathname.endsWith("/availability"))
      return json({
        from: at(0),
        to: at(DAY),
        members: people.map(({ memberId }) => ({
          memberId,
          busy: [],
          help: memberId === "an" ? (anHelp ?? null) : null,
          slots:
            memberId === "an"
              ? [{ id: "f", startsAt: at(DAY), endsAt: at(DAY + HOUR) }]
              : [],
        })),
      })
    return json([])
  })
  const router = createMemoryRouter(
    [
      { path: "/app/shows/:spaceId/people", element: <PeoplePage /> },
      { path: "*", element: null },
    ],
    { initialEntries: [`/app/shows/s/people${search}`] }
  )
  render(
    <Provider store={store}>
      <FillFreeTimeContext value={fill}>
        <RouterProvider router={router} />
      </FillFreeTimeContext>
      <Toaster />
    </Provider>
  )
  return {
    router,
    requests,
    everybodyAnswers: () => {
      replies = ["An", "Linh", "Chi", "Me"]
      store.dispatch(api.util.invalidateTags([{ type: "Rehearsals", id: "s" }]))
    },
  }
}
const name = (who: string) =>
  screen.findByRole("button", { name: who, expanded: false })
const names = () =>
  screen
    .getAllByRole("button")
    .filter((b) => b.hasAttribute("aria-expanded"))
    .map((b) => b.textContent)
    .filter((text) => NAMES.includes(text ?? ""))
const chip = (label: string) => screen.findByRole("button", { name: label })

/** Opens the address, copies, and answers with the text. */
const copied = async (address: string, changes?: Changes) => {
  const writeText = vi.fn<Clipboard["writeText"]>(() => Promise.resolve())
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
  open(address, true, "Me", changes)
  fireEvent.click(
    await screen.findByRole("button", { name: "Copy a reminder" })
  )
  return writeText.mock.calls[0][0]
}

describe("the list", () => {
  it("shows only the people something is open about", async () => {
    const { router } = open()
    const noAnswer = "No answer for Fri 25 Dec, 2 people"
    fireEvent.click(await chip(noAnswer))
    await waitFor(() => expect(names()).toEqual(["Chi", "Linh"]))
    expect(router.state.location.search).toBe("?only=answer")
    expect(screen.getByText("2 people haven't answered")).toBeVisible()
    fireEvent.click(await chip(noAnswer))
    await waitFor(() => expect(names()).toEqual(NAMES))
  })

  it("asks exactly these people about exactly this rehearsal, like Home", async () => {
    expect(await copied("?only=answer")).toMatch(
      /^Hi everyone\. There's a .* rehearsal on Fri 25 Dec, 09:00–11:00\. Can you come\? Still waiting for Chi and Linh\. Answer here: .*\/shows\/s\/rehearsals$/
    )
  })

  it("leads from people without songs to the songs without people", async () => {
    open("?only=songs")
    expect(
      await screen.findByRole("link", { name: "Choose who plays" })
    ).toHaveAttribute("href", "/app/shows/s/lineup?todo=unassigned&cast=1")
    expect(screen.queryByRole("button", { name: /reminder/ })).toBeNull()
  })

  it("has nothing to offer them when every song has its people", async () => {
    open("?only=songs", true, "Me", { gaps: false })
    await waitFor(() => expect(names()).toContain("Giang"))
    expect(screen.queryByRole("link", { name: "Choose who plays" })).toBeNull()
  })

  it("asks somebody themselves when a club admin has taken all their parts away", async () => {
    // The person had chosen some, so show admins can't choose for them.
    const linh = { capabilities: [], partsOpen: false }
    expect(await copied("?only=parts", { linh })).toMatch(
      /What do you sing or play\?/
    )
    expect(
      screen.queryByRole("button", { name: "Choose their parts" })
    ).toBeNull()
  })

  it("lets the show admin fill in the parts of one person, and asks several", async () => {
    open("?only=parts", true, "Me", { noParts: ["Giang"] })
    fireEvent.click(
      await screen.findByRole("button", { name: "Choose their parts" })
    )
    expect(
      await screen.findByRole("dialog", { name: /Giang/ })
    ).toBeInTheDocument()
    cleanup()
    store.dispatch(api.util.resetApiState())
    expect(await copied("?only=parts", { noParts: ["Giang", "Hà"] })).toMatch(
      /^Hi everyone\. What do you sing or play\? Still waiting for Giang and Hà\./
    )
  })

  it("combines a chip with the search", async () => {
    open("?only=answer&find=lin")
    await waitFor(() => expect(names()).toEqual(["Linh"]))
    expect(screen.getByText("1 person hasn't answered")).toBeVisible()
  })

  it("finds the people of a part that is tapped", async () => {
    open()
    fireEvent.click(await chip("Drums, 1 person"))
    await waitFor(() => expect(names()).toEqual(["Linh"]))
    expect(screen.getByRole("searchbox")).toHaveValue("Drums")
    fireEvent.click(await chip("Drums, 1 person"))
    await waitFor(() => expect(names()).toEqual(NAMES))
  })

  it("says of somebody who is only invited that they have not joined, before what they can play", async () => {
    open("", true, "Me", { linh: { isInvited: true } })
    const row = (await name("Linh")).closest("li")!
    expect(row).toHaveTextContent("Invited, not joined yet. Drums")
    cleanup()
    store.dispatch(api.util.resetApiState())
    open("", true, "Me", { linh: { isInvited: true, capabilities: [] } })
    const again = (await name("Linh")).closest("li")!
    expect(again).toHaveTextContent("Invited, not joined yet")
    expect(again).not.toHaveTextContent("No parts chosen yet")
  })

  it("keeps the chip when nobody is left, and leads back to everybody", async () => {
    const { everybodyAnswers } = open("?only=answer")
    await screen.findByText("2 people haven't answered")
    everybodyAnswers()
    expect(await screen.findByText("Everyone has answered.")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Show everyone" }))
    await waitFor(() => expect(names()).toEqual(NAMES))
  })

  it("has no chips for members, and ignores one in the address", async () => {
    open("?only=answer", false)
    await name("Linh")
    expect(names()).toEqual(NAMES)
    expect(screen.queryByRole("button", { name: /^No / })).toBeNull()
  })

  it("keeps the list when the rehearsals are refused, and does not ask for them without end", async () => {
    const { requests } = open("?person=linh", true, "Me", {
      failing: "/rehearsals",
    })
    expect(await screen.findByText(/^Has 2 songs/)).toBeVisible()
    // Long enough for the list to go and come back many times.
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)))
    expect(names()).toEqual(NAMES)
    const asked = requests.filter((r) => r.url.endsWith("/rehearsals")).length
    expect(asked).toBeLessThanOrEqual(3)
  })

  it("asks nobody for anything once the show is over, and remembers who was on what", async () => {
    const { requests } = open("?only=free&person=linh", true, "Me", {
      daysLeft: -2,
    })
    expect(await screen.findByText("Performed 2 songs.")).toBeVisible()
    expect(names()).toEqual(NAMES)
    expect(screen.queryByRole("button", { name: /^No / })).toBeNull()
    expect(screen.queryByRole("button", { name: /reminder/ })).toBeNull()
    expect(screen.queryByText(/free time/)).toBeNull()
    expect(requests.some((r) => r.url.includes("availability"))).toBe(false)
  })
})

describe("free time filled in by a show admin", () => {
  const fill = vi.fn()
  beforeEach(() => fill.mockClear())
  const names = () =>
    (fill.mock.lastCall as [ToFill])[0].people.map(({ name }) => name)

  it("is offered beside the reminder, for exactly the people it names", async () => {
    open("?only=free", true, "Me", { fill })
    const copy = await screen.findByRole("button", { name: "Copy a reminder" })
    const button = screen.getByRole("button", { name: "Mark it for them" })
    expect(button.parentElement).toBe(copy.parentElement)
    expect(button).toHaveAccessibleDescription(/haven't marked free time$/)
    fireEvent.click(button)
    // The reader is missing as well, and does it on their own page. An has marked some.
    expect(names()).toEqual(NAMES.filter((n) => n !== "Me" && n !== "An"))
  })

  it("is offered once in the open row of somebody who is missing", async () => {
    open("?person=linh", true, "Me", { fill })
    fireEvent.click(
      await screen.findByRole("button", { name: "Mark free time for them" })
    )
    expect(names()).toEqual(["Linh"])
    expect(screen.getAllByRole("button", { name: /for them$/ })).toHaveLength(1)
  })

  it("stands in the same place for a change, and says whose word it was", async () => {
    open("?person=an", true, "Me", { fill })
    const button = await screen.findByRole("button", {
      name: "Change free time for them",
    })
    // Under the first sentence, in front of songs, rehearsals and free time.
    const songs = screen.getByRole("heading", { name: /^Songs/ })
    expect(button.compareDocumentPosition(songs)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
    expect(screen.getAllByRole("button", { name: /for them$/ })).toHaveLength(1)
    fireEvent.click(button)
    expect(names()).toEqual(["An"])
    expect(screen.getByText("An marked this")).toBeVisible()
    cleanup()
    store.dispatch(api.util.resetApiState())
    open("?person=an", true, "Me", { anHelp: aHelp(["Tam Lê"]) })
    expect(await screen.findByText("Added by Tam Lê")).toBeVisible()
  })

  it("is not offered in the reader's own row, nor to members", async () => {
    open("?person=me", true, "Me", { fill })
    await screen.findAllByText(/two weeks/)
    expect(screen.queryByRole("button", { name: /for them$/ })).toBeNull()
    cleanup()
    store.dispatch(api.util.resetApiState())
    open("?person=linh", false)
    await screen.findByText(/^Has 2 songs/)
    expect(screen.queryByRole("button", { name: /for them$/ })).toBeNull()
  })
})

describe("the open row", () => {
  const openRow = async (who: string, canManage = true, admin?: string) => {
    const page = open("", canManage, admin)
    fireEvent.click(await name(who))
    const button = await screen.findByRole("button", {
      name: who,
      expanded: true,
    })
    await screen.findByText(/^(You have|You don't|Has|Doesn't) /)
    return { ...page, button, ...openPanel(who) }
  }
  const openPanel = (who: string) => {
    const button = screen.getByRole("button", { name: who, expanded: true })
    const panel = document.getElementById(button.getAttribute("aria-controls")!)
    return { panel: within(panel!) }
  }

  it("answers how somebody is doing, with a reminder for what they owe", async () => {
    const { panel } = await openRow("Linh")
    expect(
      await panel.findByText(
        "Has 2 songs. Hasn't said if they're coming to 1 rehearsal. Hasn't marked free time for the next two weeks."
      )
    ).toBeVisible()
    expect(panel.getByRole("button", { name: "Copy a reminder" })).toBeVisible()
    expect(
      panel.getByRole("button", { name: "Copy their parts" })
    ).toBeVisible()
    expect(panel.getByRole("link", { name: /No answer yet/ })).toHaveAttribute(
      "href",
      "/app/shows/s/rehearsals?answers=r"
    )
  })

  it("names who chose somebody's parts in the same words, whether or not the reader may change them", async () => {
    const by = { memberId: "tam", name: "Tam Lê" }
    open("?person=linh", true, "Me", { linh: { partsBy: by } })
    expect(await screen.findByText("Chosen by Tam Lê")).toBeVisible()
    cleanup()
    store.dispatch(api.util.resetApiState())
    open("?person=linh", true, "Me", { linh: { partsBy: by, partsOpen: true } })
    expect(await screen.findByText("Chosen by Tam Lê")).toBeVisible()
  })

  it("says once what is missing, with what to do about it", async () => {
    open("?person=giang", true, "Me", { noParts: ["Giang"] })
    await screen.findByText(
      "Doesn't have a song yet. Hasn't marked free time for the next two weeks."
    )
    const { panel } = openPanel("Giang")
    expect(panel.getByRole("link", { name: /needs? people$/ })).toBeVisible()
    expect(
      panel.getByRole("button", { name: "Choose their parts" })
    ).toBeVisible()
    expect(panel.queryByText(/No parts chosen yet/)).toBeNull()
    expect(panel.queryByRole("heading", { name: "Free time" })).toBeNull()
    expect(panel.getAllByText(/free time/)).toHaveLength(2)
    cleanup()
    store.dispatch(api.util.resetApiState())
    // Every song has its people, so there is nothing to say about songs either.
    open("?person=giang", true, "Me", { gaps: false })
    await screen.findByText(/^Doesn't have a song yet/)
    expect(screen.queryByRole("heading", { name: "Songs" })).toBeNull()
  })

  it("has no reminder for somebody who owes nothing", async () => {
    const { panel } = await openRow("An")
    expect(
      await panel.findByText(
        "Has 1 song. Coming to 1 rehearsal. Free on 1 day in the next two weeks."
      )
    ).toBeVisible()
    expect(panel.queryByRole("button", { name: "Copy a reminder" })).toBeNull()
  })

  it("shows members songs and nothing that is only for show admins", async () => {
    const { panel } = await openRow("Linh", false)
    expect(panel.getByText("Has 2 songs.")).toBeVisible()
    expect(panel.queryByText("Rehearsals")).toBeNull()
    expect(panel.queryByText("Free time")).toBeNull()
    expect(panel.queryAllByRole("button")).toEqual([])
  })

  it("closes with Escape from inside, and the keyboard is back on the name", async () => {
    const { panel, button } = await openRow("Linh")
    const inside = await panel.findByRole("button", { name: "Copy a reminder" })
    inside.focus()
    fireEvent.keyDown(inside, { key: "Escape" })
    await waitFor(() =>
      expect(button).toHaveAttribute("aria-expanded", "false")
    )
    expect(button).toHaveFocus()
  })

  it("has a message for whoever plays a song instead", async () => {
    const { panel } = await openRow("An")
    fireEvent.click(
      await panel.findByRole("button", { name: "Change people for Tình Cờ" })
    )
    const sheet = within(await screen.findByRole("dialog"))
    fireEvent.click(sheet.getByRole("button", { name: /^Chi/ }))
    const told = within(
      (await screen.findByText("Let them know")).closest("section")!
    )
    expect(told.getByText("Chi")).toBeInTheDocument()
    expect(told.getByText("Vocals in “Tình Cờ”")).toBeInTheDocument()
    expect(told.queryByText("An")).toBeNull()
  })

  it("changes the role at once and takes it back with Undo", async () => {
    const { panel, requests } = await openRow("Linh")
    fireEvent.click(panel.getByRole("button", { name: "Make show admin" }))
    expect(await screen.findByText("Linh is now a show admin")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() =>
      expect(requests.filter((r) => r.method === "PATCH")).toHaveLength(2)
    )
    expect(
      await panel.findByRole("button", { name: "Make show admin" })
    ).toBeVisible()
  })

  it("asks before nobody runs the show anymore", async () => {
    const { panel, requests } = await openRow("Linh", true, "Linh")
    fireEvent.click(panel.getByRole("button", { name: "Remove show admin" }))
    const dialog = within(await screen.findByRole("dialog"))
    expect(
      dialog.getByText(
        "This show will have no show admin. Club admins can still change it."
      )
    ).toBeVisible()
    expect(requests.some((r) => r.method === "PATCH")).toBe(false)
    fireEvent.click(dialog.getByRole("button", { name: "Remove show admin" }))
    expect(
      await screen.findByText("Linh isn't a show admin any more")
    ).toBeVisible()
  })
})
