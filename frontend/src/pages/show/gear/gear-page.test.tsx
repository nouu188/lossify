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
import type { GearDto, GearThingDto } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { aShow, at, NOW } from "@/lib/overview.fixture"
import { aGear, aThing, anAmp, bringer } from "@/pages/show/gear/gear.fixture"
import GearPage from "@/pages/show/gear/gear-page"
import { toTellOf } from "@/pages/show/gear/to-tell"
import { makeSong, MEMBERS } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"
import { en } from "@/test/setup-texts"

const member = (id: string, name: string, ...capabilities: string[]) => ({
  ...MEMBERS[0],
  memberId: id,
  name,
  capabilities,
})
const people = [
  member("me", "Tam Lê"),
  member("an", "Minh An", "Guitar"),
  member("huong", "Hướng", "Guitar", "Bass"),
]
const song = makeSong({
  id: "a",
  parts: [
    { id: "1", name: "Guitar", memberIds: ["an"] },
    { id: "2", name: "Bass", memberIds: ["huong"] },
  ],
})

let requests: { path: string; body: unknown }[]
let written: string
/** What the server answers to a change. */
let respond: (path: string, body: unknown) => Response

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
  requests = []
  written = ""
  sessionStorage.clear()
  toTellOf("me", "s").clear()
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }))
  Element.prototype.scrollIntoView = () => {}
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (text: string) => void (written = text) },
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(
  gear: GearDto,
  {
    canManage = true,
    days = 20,
    inShow = true,
    rehearsals = [] as unknown[],
  } = {}
) {
  let list = gear
  respond = () => json({ gear: list, undoId: "u" })
  stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    if (request.method !== "GET") {
      const body: unknown = await request.json()
      const path = `${request.method} ${pathname.replace("/api/spaces/s/gear", "")}`
      requests.push({ path, body })
      return respond(path, body)
    }
    if (pathname === "/api/me")
      return json({
        user: { id: "u", name: "Tam Lê" },
        memberships: [
          {
            workspaceId: "w",
            memberId: "me",
            parts: [],
            timezone: "Asia/Ho_Chi_Minh",
          },
        ],
      })
    if (pathname.endsWith("/gear")) return json(list)
    if (pathname.endsWith("/songs")) return json([song])
    if (pathname.endsWith("/members")) return json(people.slice(inShow ? 0 : 1))
    if (pathname.endsWith("/rehearsals")) return json(rehearsals)
    if (pathname.endsWith("/spaces/s"))
      return json({
        ...aShow(days, { space: { canManage } }).space,
        id: "s",
        name: "Tình Ca",
        venue: "Hội trường A",
        lineup: [{ id: "x", name: "Mở màn", songIds: ["a"] }],
      })
    return json([])
  })
  const router = createMemoryRouter(
    [{ path: "/app/shows/:spaceId/lineup/gear", element: <GearPage /> }],
    { initialEntries: ["/app/shows/s/lineup/gear"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  await waitFor(() =>
    expect(document.querySelector("h2, [class*=text-balance]")).not.toBeNull()
  )
  return {
    /** What the server has from now on. */
    now: (next: GearDto) => void (list = next),
  }
}

const row = (name: string) =>
  within(
    screen
      .getAllByRole("listitem")
      .find((li) => within(li).queryByRole("heading", { name, level: 3 }))!
  )
const press = async (button: HTMLElement) => {
  await act(async () => void fireEvent.click(button))
}
const names = (list: Pick<typeof screen, "queryAllByRole">) =>
  list
    .queryAllByRole("button")
    .map((b) => b.getAttribute("aria-label") ?? b.textContent)
const thingNames = () =>
  screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)

/** The show of `open`, unless a test names another day. */
const SHOW = at(20 * DAY + 10 * HOUR)
/** What the page showed, for the server to compare. */
const seen = (changes: { memberIds?: string[]; atVenue?: boolean } = {}) => ({
  memberIds: [],
  atVenue: false,
  venue: "Hội trường A",
  eventAt: SHOW,
  ...changes,
})

const guitar = (changes: Partial<GearThingDto> = {}) =>
  aThing("Guitar", {
    setlist: { songs: 3, together: { song: "Tình Cờ", players: 2 } },
    ...changes,
  })

describe("a row, for admins", () => {
  it("offers the people who play it, somebody else, and that it is at the venue", async () => {
    await open(aGear([guitar(), anAmp()]))
    expect(row("Guitar").getByText("Nobody yet.")).toBeVisible()
    expect(
      row("Guitar").getByText(/Used in 3 songs\. “Tình Cờ” needs 2 players\./)
    ).toBeVisible()
    const group = row("Guitar").getByRole("group", {
      name: "Choose who brings Guitar",
    })
    expect(names(within(group))).toEqual([
      "Minh An",
      "Hướng",
      "Someone else",
      "Already at the venue",
    ])
    // The app does not know who owns an amp.
    expect(names(row("Ampli bass"))).toEqual([
      "Choose someone",
      "Already at the venue",
      "More for Ampli bass",
    ])
  })

  it("chooses with one tap, goes on to the next open thing, and then to telling them", async () => {
    await open(aGear([guitar(), aThing("Bass")]))
    respond = (_, body) => {
      const { choices } = body as {
        choices: { thing: string; memberIds: string[] }[]
      }
      const chosen = Object.fromEntries(
        choices.map((c) => [c.thing, c.memberIds.map((id) => bringer(id))])
      )
      return json({
        gear: aGear([
          guitar({ bringers: chosen.Guitar ?? [bringer("an")] }),
          aThing("Bass", { bringers: chosen.Bass ?? [] }),
        ]),
        undoId: "u",
      })
    }
    await press(row("Guitar").getByRole("button", { name: "Minh An" }))
    expect(requests).toEqual([
      {
        path: "PUT /people",
        body: {
          choices: [
            {
              thing: "Guitar",
              memberIds: ["an"],
              seen: seen(),
            },
          ],
        },
      },
    ])
    expect(row("Guitar").getByText("no answer yet")).toBeVisible()
    expect(row("Bass").getByRole("button", { name: "Hướng" })).toHaveFocus()
    expect(
      await screen.findByText("Minh An is down to bring Guitar")
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Copy a message for An" })
    ).toBeVisible()

    await press(row("Bass").getByRole("button", { name: "Hướng" }))
    const tell = screen
      .getByText("Lossify doesn't notify them, so send them a message.")
      .parentElement!.querySelector("button")!
    expect(tell).toHaveFocus()
    // To several people the whole list.
    await press(tell)
    expect(written).toContain("Gear for Tình Ca")
    expect(written).toContain("Minh An: Guitar")
  })

  it("replaces who can't, and keeps who still brings it", async () => {
    await open(
      aGear([
        guitar({ bringers: [bringer("huong", "no"), bringer("me", "yes")] }),
      ])
    )
    expect(row("Guitar").getByText("One more person is needed.")).toBeVisible()
    expect(row("Guitar").getByText("can't bring it")).toBeVisible()
    await press(row("Guitar").getByRole("button", { name: "Minh An" }))
    expect(requests[0].body).toMatchObject({
      choices: [{ memberIds: ["me", "an"] }],
    })
  })

  it("writes down an answer that somebody gave by voice", async () => {
    await open(aGear([guitar({ bringers: [bringer("an")] })]))
    fireEvent.click(row("Guitar").getByRole("button", { name: /^Minh An/ }))
    await press(
      await screen.findByRole("menuitemradio", { name: "Can't bring it" })
    )
    expect(requests).toEqual([
      {
        path: "PUT /answers/an",
        body: { thing: "Guitar", answer: "no", eventAt: SHOW },
      },
    ])
  })

  it("asks for one person more only where more play at once than bring", async () => {
    const own = { bringers: [bringer("an", "yes")] }
    await open(aGear([guitar(own), aThing("Bass", own)]))
    expect(
      row("Guitar").getByRole("button", { name: "Add someone" })
    ).toBeVisible()
    expect(
      row("Bass").queryByRole("button", { name: "Add someone" })
    ).not.toBeInTheDocument()
    expect(
      row("Bass").getByRole("button", { name: "Change who brings Bass" })
    ).toBeVisible()
  })

  it("says what is at the venue, what was there before the venue changed, and what no song needs", async () => {
    const page = await open(
      aGear([
        aThing("Drums", { atVenue: true }),
        aThing("Bass", { wasAt: "Phòng CLB" }),
        aThing("Cajon", { setlist: null, bringers: [bringer("an", "yes")] }),
      ])
    )
    expect(row("Drums").getByText("Already at the venue")).toBeVisible()
    expect(
      row("Bass").getByText(
        /It was already at Phòng CLB\. The venue has changed\./
      )
    ).toBeVisible()
    expect(
      row("Cajon").getByText("No song in the setlist needs Cajon any more.")
    ).toBeVisible()
    page.now(aGear([aThing("Drums"), aThing("Bass")]))
    await press(
      row("Cajon").getByRole("button", { name: "Remove from the list" })
    )
    expect(requests[0]).toEqual({
      path: "PATCH /thing",
      body: {
        thing: "Cajon",
        seen: seen({ memberIds: ["an"] }),
        isOff: true,
      },
    })
    expect(thingNames()).not.toContain("Cajon")
  })

  it("brings back with one tap what was there before", async () => {
    const before = aGear([guitar({ bringers: [bringer("an", "yes")] })])
    const page = await open(before)
    page.now(aGear([guitar({ atVenue: true })]))
    fireEvent.click(
      row("Guitar").getByRole("button", { name: "More for Guitar" })
    )
    await press(
      await screen.findByRole("menuitemcheckbox", {
        name: "Already at the venue",
      })
    )
    expect(row("Guitar").queryByText("Minh An")).not.toBeInTheDocument()
    page.now(before)
    await press(await screen.findByRole("button", { name: "Undo" }))
    expect(requests.at(-1)).toEqual({
      path: "POST /undo",
      body: { undoId: "u" },
    })
    expect(row("Guitar").getByText("Minh An")).toBeVisible()
  })

  it("takes a change back when somebody else was faster, and says so", async () => {
    await open(aGear([guitar()]))
    respond = () =>
      json(
        {
          code: "conflict/stale-version",
          reason: "changed-meanwhile",
          status: 409,
        },
        409
      )
    await press(row("Guitar").getByRole("button", { name: "Minh An" }))
    expect(
      await screen.findByText("Someone has just changed this.")
    ).toBeVisible()
    expect(row("Guitar").getByText("Nobody yet.")).toBeVisible()
  })
})

describe("the list of people", () => {
  const openPeople = async (button: string) => {
    fireEvent.click(row("Guitar").getByRole("button", { name: button }))
    return within(await screen.findByRole("dialog"))
  }

  it("takes one tap while nobody is on it, and who can't stands at the end without one", async () => {
    await open(aGear([guitar({ bringers: [bringer("an", "no")] })]))
    const list = await openPeople("Someone else")
    expect(list.getByText("Who brings Guitar?")).toBeVisible()
    const rows = list.getAllByRole("listitem")
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Hướng"),
      expect.stringContaining("Tam Lê (you)"),
      expect.stringContaining("Minh Ancan't bring it"),
    ])
    expect(within(rows[2]).getByRole("button")).toBeDisabled()
    await press(within(rows[1]).getByRole("button"))
    expect(requests[0].body).toMatchObject({
      choices: [{ memberIds: ["me"] }],
    })
  })

  it("saves ticks when it closes, and nothing after Escape", async () => {
    await open(aGear([guitar({ bringers: [bringer("an", "yes")] })]))
    let list = await openPeople("Add someone")
    fireEvent.click(list.getByRole("checkbox", { name: /Hướng/ }))
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    expect(requests).toEqual([])
    list = await openPeople("Add someone")
    fireEvent.click(list.getByRole("checkbox", { name: /Hướng/ }))
    await press(list.getByRole("button", { name: "Done" }))
    expect(requests[0].body).toMatchObject({
      choices: [{ memberIds: ["an", "huong"] }],
    })
  })
})

describe("for the whole list", () => {
  it("chooses by who plays with one tap, and goes to what is still open", async () => {
    const page = await open(aGear([aThing("Drums"), guitar(), aThing("Bass")]))
    expect(screen.getByText("All 3 things still need someone.")).toBeVisible()
    page.now(
      aGear([
        aThing("Drums"),
        guitar({ bringers: [bringer("an")] }),
        aThing("Bass", { bringers: [bringer("huong")] }),
      ])
    )
    await press(screen.getByRole("button", { name: "Choose by who plays" }))
    expect(requests[0].body).toMatchObject({
      choices: [
        { thing: "Guitar", memberIds: ["an"] },
        { thing: "Bass", memberIds: ["huong"] },
      ],
    })
    expect(
      screen.queryByRole("button", { name: "Choose by who plays" })
    ).not.toBeInTheDocument()
    // The button is gone. What is left to do has the keyboard.
    await waitFor(() =>
      expect(
        row("Drums").getByRole("button", { name: "Choose someone" })
      ).toHaveFocus()
    )
  })

  it("reminds those who have not answered, from a week before", async () => {
    const things = [
      guitar({ bringers: [bringer("an")] }),
      aThing("Bass", { note: "4 dây", bringers: [bringer("an")] }),
    ]
    await open(aGear(things), { days: 8 })
    expect(screen.queryByText(/hasn't answered/)).not.toBeInTheDocument()
    cleanup()
    store.dispatch(api.util.resetApiState())
    await open(aGear(things), { days: 7 })
    expect(screen.getByText("1 person hasn't answered: Minh An")).toBeVisible()
    await press(screen.getByRole("button", { name: "Copy a reminder" }))
    expect(written).toMatch(
      /^Hi An\. .*Can you bring Guitar and Bass \(4 dây\)\?/
    )
  })

  it("sets a time with one tap on a rehearsal at the venue", async () => {
    const startsAt = at(19 * DAY + 9 * HOUR)
    await open(aGear([guitar()]), {
      rehearsals: [
        {
          id: "r",
          startsAt,
          endsAt: startsAt,
          location: "hội trường a",
          songIds: [],
          calledMemberIds: [],
        },
      ],
    })
    expect(screen.getByText("No arrival time yet.")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Add a time" }))
    const dialog = within(await screen.findByRole("dialog"))
    await press(
      await dialog.findByRole("button", { name: /^Rehearsal on Mon/ })
    )
    expect(requests).toEqual([
      {
        path: "PATCH ",
        body: {
          bringBy: new Date(startsAt).toISOString(),
          seen: { bringBy: null, eventAt: SHOW },
        },
      },
    ])
    expect(await screen.findByText("Added the time")).toBeVisible()
    await press(screen.getByRole("button", { name: "Undo" }))
    expect(requests.at(-1)).toEqual({
      path: "POST /undo",
      body: { undoId: "u" },
    })
  })

  it("closes the choice of a time when somebody else has chosen one, and says so", async () => {
    const page = await open(aGear([guitar()], { bringBy: at(19 * DAY) }))
    fireEvent.click(screen.getByRole("button", { name: /^Change: When/ }))
    const dialog = within(await screen.findByRole("dialog"))
    page.now(aGear([guitar()], { bringBy: at(18 * DAY + 3 * HOUR) }))
    respond = () =>
      json(
        {
          code: "conflict/stale-version",
          reason: "changed-meanwhile",
          status: 409,
        },
        409
      )
    await press(dialog.getByRole("button", { name: en.show.gear.when.none }))
    expect(requests[0].body).toMatchObject({
      bringBy: null,
      seen: { bringBy: at(19 * DAY), eventAt: SHOW },
    })
    expect(
      await screen.findByText("Someone has just changed this.")
    ).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByText("When should it be there?")).toBeNull()
    )
    expect(screen.getByText(/by 12:00 on Sun 10 Jan/)).toBeVisible()
  })

  it("does not take a day that has passed", async () => {
    await open(aGear([guitar()], { bringBy: at(1 - DAY) }))
    fireEvent.click(screen.getByRole("button", { name: /^Change: When/ }))
    const dialog = within(await screen.findByRole("dialog"))
    await press(dialog.getByRole("button", { name: "Save" }))
    expect(dialog.getByText("Choose a time from today onwards")).toBeVisible()
    expect(requests).toEqual([])
  })

  it("does not take a time after the show has begun", async () => {
    await open(aGear([guitar()], { bringBy: at(20 * DAY + 10 * HOUR + 1) }))
    fireEvent.click(screen.getByRole("button", { name: /^Change: When/ }))
    const dialog = within(await screen.findByRole("dialog"))
    await press(dialog.getByRole("button", { name: "Save" }))
    expect(
      dialog.getByText("Choose a time before the show starts")
    ).toBeVisible()
    expect(requests).toEqual([])
  })

  it("adds usual things and typed ones, and a second tap takes them off", async () => {
    const page = await open(aGear([anAmp()], { off: ["Cajon"] }))
    fireEvent.click(screen.getByRole("button", { name: "Add gear" }))
    const dialog = within(await screen.findByRole("dialog"))
    const cajon = dialog.getByRole("button", { name: "Cajon" })
    expect(cajon).toHaveAttribute("aria-pressed", "false")
    page.now(aGear([anAmp(), aThing("Cajon")]))
    await press(cajon)
    expect(requests[0]).toEqual({ path: "POST ", body: { name: "Cajon" } })
    expect(cajon).toHaveAttribute("aria-pressed", "true")

    const field = dialog.getByLabelText("Name")
    fireEvent.change(field, { target: { value: " ampli  BASS " } })
    fireEvent.submit(field.closest("form")!)
    expect(await dialog.findByText(/already on the list/)).toBeVisible()
    expect(requests).toHaveLength(1)

    fireEvent.change(field, { target: { value: "Quạt" } })
    respond = () => json({ code: "x", status: 500 }, 500)
    fireEvent.submit(field.closest("form")!)
    expect(await dialog.findByText("Couldn't add Quạt.")).toBeVisible()
    // What was typed is not lost.
    expect(field).toHaveValue("Quạt")

    // The list knows it already, by its proper name.
    fireEvent.change(field, { target: { value: "quat dien" } })
    respond = () =>
      json({
        gear: aGear([anAmp(), aThing("Cajon"), anAmp({ name: "Quạt điện" })]),
        undoId: "u",
      })
    await act(async () => void fireEvent.submit(field.closest("form")!))
    await waitFor(() =>
      expect(dialog.getByRole("button", { name: "Quạt điện" })).toHaveAttribute(
        "aria-pressed",
        "true"
      )
    )
    expect(dialog.queryByRole("button", { name: "quat dien" })).toBeNull()

    respond = () => json({ gear: aGear([anAmp()]), undoId: "u" })
    await press(cajon)
    expect(requests.at(-1)!.body).toMatchObject({ thing: "Cajon", isOff: true })
    expect(cajon).toHaveAttribute("aria-pressed", "false")
  })

  it("adds with Done what is typed and not added yet, and keeps it on Escape", async () => {
    await open(aGear([anAmp()]))
    const openSheet = async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add gear" }))
      return within(await screen.findByRole("dialog"))
    }
    const isClosed = () =>
      waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    let dialog = await openSheet()
    fireEvent.change(dialog.getByLabelText("Name"), {
      target: { value: "Violin" },
    })
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    await isClosed()
    expect(requests).toEqual([])

    dialog = await openSheet()
    expect(dialog.getByLabelText("Name")).toHaveValue("Violin")
    // A refusal stays where the name is.
    respond = () => json({ code: "x", status: 500 }, 500)
    await press(dialog.getByRole("button", { name: "Done" }))
    expect(await dialog.findByText("Couldn't add Violin.")).toBeVisible()
    respond = () =>
      json({
        gear: aGear([anAmp(), anAmp({ name: "Violin" })]),
        undoId: "u",
      })
    await press(dialog.getByRole("button", { name: "Done" }))
    expect(requests.at(-1)).toEqual({ path: "POST ", body: { name: "Violin" } })
    await isClosed()
    expect(thingNames()).toContain("Violin")
    expect((await openSheet()).getByLabelText("Name")).toHaveValue("")
  })

  it("goes on in the next row when one is taken off", async () => {
    const page = await open(
      aGear([
        aThing("Cajon", { bringers: [bringer("an", "yes")] }),
        guitar({ bringers: [bringer("an", "yes")] }),
      ])
    )
    const takeOff = async (name: string) => {
      const more = row(name).getByRole("button", { name: `More for ${name}` })
      more.focus()
      fireEvent.click(more)
      await press(
        await screen.findByRole("menuitem", { name: "Remove from the list" })
      )
    }
    page.now(aGear([guitar({ bringers: [bringer("an", "yes")] })]))
    respond = () =>
      json({
        gear: aGear([guitar({ bringers: [bringer("an", "yes")] })]),
        undoId: "u",
      })
    await takeOff("Cajon")
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "More for Guitar" })
      ).toHaveFocus()
    )
  })

  it("remembers that nobody was told until a message is copied", async () => {
    const chosen = aGear([guitar({ bringers: [bringer("an")] })])
    // Away and back in the same tab.
    const again = () => {
      cleanup()
      return open(chosen)
    }
    const tell = () =>
      screen.queryByRole("button", { name: "Copy a message for An" })
    await open(aGear([guitar()]))
    respond = () => json({ gear: chosen, undoId: "u" })
    await press(row("Guitar").getByRole("button", { name: "Minh An" }))
    expect(tell()).toBeVisible()
    await again()
    expect(tell()).toBeVisible()
    await press(tell()!)
    // Still there for this visit, in case it has to go to somebody else too.
    expect(tell()).toBeVisible()
    await again()
    expect(tell()).toBeNull()
  })

  it("keeps a note that could not be saved in its field", async () => {
    await open(aGear([guitar()]))
    respond = () => json({ code: "x", status: 500 }, 500)
    fireEvent.click(
      row("Guitar").getByRole("button", { name: "More for Guitar" })
    )
    fireEvent.click(await screen.findByRole("menuitem", { name: "Add a note" }))
    const dialog = within(await screen.findByRole("dialog"))
    fireEvent.change(dialog.getByLabelText("Note"), {
      target: { value: "kèm dây" },
    })
    await press(dialog.getByRole("button", { name: "Save" }))
    expect(await dialog.findByText("Couldn't save. Try again.")).toBeVisible()
    expect(dialog.getByLabelText("Note")).toHaveValue("kèm dây")
  })
})

describe("for members", () => {
  const asMember = { canManage: false }

  it("asks about their own things, lets them take open ones, and offers nothing else", async () => {
    await open(
      aGear([
        aThing("Bass"),
        { ...guitar({ bringers: [{ memberId: "an" }] }), isOpen: true },
        aThing("Cajon", { bringers: [bringer("me")] }),
        aThing("Keyboard", { bringers: [{ memberId: "an" }] }),
      ]),
      asMember
    )
    expect(
      screen.getByRole("heading", { name: "For you to bring" })
    ).toBeVisible()
    expect(thingNames()).toEqual(["Cajon", "Bass", "Guitar", "Keyboard"])
    expect(names(row("Cajon"))).toEqual(["I can bring it", "I can't"])
    expect(names(row("Bass"))).toEqual(["I can bring it"])
    // Somebody has said no. Nobody learns who.
    expect(row("Guitar").getByText("One more person is needed.")).toBeVisible()
    expect(names(row("Guitar"))).toEqual(["I can bring it"])
    expect(names(row("Keyboard"))).toEqual([])
    expect(
      screen.queryByRole("button", { name: "Add gear" })
    ).not.toBeInTheDocument()
    expect(screen.queryByText("No arrival time yet.")).toBeNull()

    respond = () =>
      json({
        gear: aGear([aThing("Bass", { bringers: [bringer("me", "yes")] })]),
        undoId: null,
      })
    await press(row("Bass").getByRole("button", { name: "I can bring it" }))
    expect(requests).toEqual([
      {
        path: "PUT /me",
        body: { thing: "Bass", answer: "yes", eventAt: SHOW },
      },
    ])
    expect(row("Bass").getByText("You're bringing it")).toBeVisible()
    expect(row("Bass").getByRole("button", { name: "Change" })).toHaveFocus()
  })

  it("explains an empty list", async () => {
    await open(aGear([]), asMember)
    expect(screen.getByText("Nothing to bring yet")).toBeVisible()
    expect(screen.getByRole("link", { name: "Songs" })).toBeVisible()
  })
})

it("asks a club admin who is not in the show for nothing of their own", async () => {
  await open(aGear([guitar()]), { inShow: false })
  expect(
    row("Guitar").queryByRole("button", { name: "I can bring it" })
  ).toBeNull()
  expect(row("Guitar").getByRole("button", { name: "Minh An" })).toBeVisible()
})

describe("on the day", () => {
  const today = aGear(
    [
      aThing("Drums", { atVenue: true }),
      guitar({ note: "2 cây", bringers: [bringer("an")] }),
      aThing("Bass"),
      aThing("Cajon", { isHere: true, bringers: [bringer("me", "yes")] }),
    ],
    { bringBy: at(2 * HOUR) }
  )

  it("gives admins one box per thing, with nobody's things first", async () => {
    await open(today)
    expect(
      screen.getByText(
        "1 of 4 things is here. Still missing: Drums, Guitar and Bass."
      )
    ).toBeVisible()
    const boxes = screen.getAllByRole("checkbox")
    expect(boxes.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Bass, here",
      "Guitar, here",
      "Cajon, here",
      "Drums, here",
    ])
    expect(boxes[1]).toHaveAccessibleDescription("Minh An (no answer yet)")
    expect(screen.getByText("Guitar (2 cây)")).toBeVisible()
    expect(screen.queryByRole("button", { name: "I can bring it" })).toBeNull()
    await press(screen.getByText("Guitar (2 cây)"))
    expect(requests[0].body).toMatchObject({ thing: "Guitar", isHere: true })
  })

  it("shows members what is here, and still takes their answer", async () => {
    await open(
      aGear(
        [
          aThing("Cajon", { isHere: true, bringers: [{ memberId: "an" }] }),
          aThing("Bass", { bringers: [bringer("me")] }),
        ],
        { bringBy: at(2 * HOUR) }
      ),
      { canManage: false }
    )
    expect(screen.queryByRole("checkbox")).toBeNull()
    expect(row("Cajon").getByText("Here")).toBeVisible()
    expect(names(row("Bass"))).toEqual(["I can bring it", "I can't"])
  })
})

describe("once the show is over", () => {
  it("has only names, which admins can still correct", async () => {
    await open(
      aGear([
        guitar({ bringers: [bringer("me", "yes"), bringer("huong", "no")] }),
        anAmp(),
      ]),
      { days: -2 }
    )
    expect(screen.getByText("2 things.")).toBeVisible()
    expect(row("Guitar").getByText("Tam Lê")).toBeVisible()
    expect(row("Guitar").queryByText("Hướng")).toBeNull()
    expect(row("Ampli bass").getByText("Nobody was down for it.")).toBeVisible()
    expect(names(row("Ampli bass"))).toEqual([
      "Change who brings Ampli bass",
      "More for Ampli bass",
    ])
    expect(screen.queryByRole("button", { name: "Copy the list" })).toBeNull()
  })

  it("keeps what was ticked without a name, which was not missing", async () => {
    await open(aGear([aThing("Cajon", { isHere: true })]), { days: -2 })
    expect(row("Cajon").getByText("Here")).toBeVisible()
    expect(row("Cajon").queryByText("Nobody was down for it.")).toBeNull()
  })

  it("says so when there never was a list", async () => {
    await open(aGear([]), { days: -2, canManage: false })
    expect(screen.getByText("Nothing was on the list")).toBeVisible()
  })
})

it("gives the question back when the answer was not saved, and the keyboard with it", async () => {
  await open(aGear([guitar({ bringers: [bringer("me")] })]), {
    canManage: false,
  })
  respond = () => json({ code: "x", status: 500 }, 500)
  const yes = () =>
    row("Guitar").getByRole("button", { name: "I can bring it" })
  yes().focus()
  await press(yes())
  await waitFor(() => expect(yes()).toHaveFocus())
})

it("says in Vietnamese what has arrived", async () => {
  inVietnamese()
  const says = async (words: string, ...things: GearThingDto[]) => {
    cleanup()
    store.dispatch(api.util.resetApiState())
    await open(aGear(things, { bringBy: at(2 * HOUR) }))
    const text = document.body.textContent.replaceAll("\u00a0", " ")
    expect(text).toContain(words)
  }
  const here = { isHere: true }
  await says("Guitar chưa đến nơi.", guitar())
  await says("Guitar đã có. ", guitar(here))
  await says("Cả 2 món đồ đều chưa đến nơi.", guitar(), aThing("Bass"))
  await says("Đã có đủ 2 món đồ. ", guitar(here), aThing("Bass", here))
})

it("says it in Vietnamese", async () => {
  inVietnamese()
  await open(
    aGear([guitar({ bringers: [bringer("an")] }), aThing("Bass")], {
      bringBy: at(18 * DAY + 9 * HOUR),
      dayChanged: true,
    })
  )
  expect(screen.getByText("Bass chưa có người mang.")).toBeVisible()
  expect(
    screen.getByText("Mang đến Hội trường A trước 18:00, Chủ nhật 10/1.")
  ).toBeVisible()
  expect(
    screen.getByText("Ngày diễn đã đổi, nên mọi người cần trả lời lại.")
  ).toBeVisible()
  expect(row("Guitar").getByText("chưa trả lời")).toBeVisible()
})
