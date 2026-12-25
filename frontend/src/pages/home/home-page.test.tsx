import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import type { ContextType } from "react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { rehearsalsApi } from "@/app/api/endpoints/rehearsals"
import { store } from "@/app/store"
import type {
  ClubOverviewDto,
  HomeBackstageDto,
  HomeDto,
  HomeThingDto,
  InvitationDto,
  PictureSortDto,
  RehearsalDto,
  Role,
  SpaceSummaryDto,
} from "@/contracts/api"
import { DAY, HOUR, MINUTE } from "@/contracts/logic"
import {
  anOverview,
  aRehearsal,
  aShow,
  at,
  NOW,
  person,
} from "@/lib/overview.fixture"
import { aPoll, aPollTime, says } from "@/lib/polls.fixture"
import { aHelp, aTime } from "@/pages/availability/free-time.fixture"
import { FillFreeTimeContext } from "@/pages/availability/use-fill-free-time"
import { markSeen } from "@/features/backstage/seen"
import HomePage from "@/pages/home/home-page"
import { aPicture, noBackstage } from "@/pages/show/pictures/backstage.fixture"
import { anAlbum, aSort } from "@/pages/show/pictures/pictures.fixture"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"
import { marked, unmarked } from "@/test/marks"
import { en } from "@/test/setup-texts"
import { putTexts } from "@/texts"

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true })
  store.dispatch(api.util.resetApiState())
})
afterEach(() => {
  cleanup()
  // The store has one more thing to tell, in the next frame. Without it the next test would hear nothing.
  vi.advanceTimersByTime(100)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const aHome = (overview: ClubOverviewDto): HomeDto => ({
  shows: overview.shows.map(({ space }) => ({
    space,
    songs: [],
    nextRehearsals: [],
    polls: [],
    gear: { bringBy: null, things: [] },
  })),
  hasUpcomingAvailability: true,
  freeTimeHelp: null,
  backstage: null,
})

function open({
  overview,
  home = aHome(overview()),
  spaces = overview().shows.map(({ space }) => space),
  invitations = [],
  role = "member",
  wait = 0,
  withPictures = [],
  withBackstage = [],
  sort = null,
  managesShows = true,
  capabilities = ["Vocals"],
  fill = () => undefined,
}: {
  overview: () => ClubOverviewDto
  home?: HomeDto | (() => HomeDto)
  /** All shows the reader can open, also those that are over. */
  spaces?: SpaceSummaryDto[]
  invitations?: InvitationDto[]
  role?: Role
  /** How long the server takes for the overview. */
  wait?: number
  /** The shows that have pictures. */
  withPictures?: string[]
  /** The shows with a backstage picture. */
  withBackstage?: string[]
  /** How the sorting of them stands. */
  sort?: PictureSortDto | null
  managesShows?: boolean
  /** What the reader sings or plays. */
  capabilities?: string[]
  /** Opens the sheet for somebody's free time. */
  fill?: ContextType<typeof FillFreeTimeContext>
}) {
  const requests = stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: { id: "u", name: "Me", email: "me@x.org", avatarUrl: null },
        memberships: [
          {
            memberId: "me",
            workspaceId: "w",
            workspaceName: "Lossless",
            role,
            timezone: "Asia/Ho_Chi_Minh",
            capabilities,
            partsBy: null,
            parts: ["Vocals"],
            managesShows,
            canInvite: false,
          },
        ],
        invitations,
      })
    if (pathname.endsWith("/spaces")) return json(spaces)
    if (pathname.endsWith("/pictures"))
      return json({
        albums: withPictures.some((id) => pathname.includes(`/${id}/`))
          ? [anAlbum()]
          : [],
        listsFolders: false,
      })
    if (pathname.endsWith("/pictures/sort")) return json({ sort })
    if (pathname.endsWith("/backstage"))
      return json({
        ...noBackstage,
        pictures: withBackstage.some((id) => pathname.includes(`/${id}/`))
          ? [aPicture("a", 60)]
          : [],
      })
    if (pathname.endsWith("/availability"))
      return json({ slots: [], help: null })
    if (pathname.endsWith("/overview")) {
      await new Promise((resolve) => setTimeout(resolve, wait))
      return json(overview())
    }
    if (pathname.endsWith("/home"))
      return json(typeof home === "function" ? home() : home)
    // An answer that is saved comes back with its rehearsal.
    const answered = /\/rehearsals\/([^/]+)\/me$/.exec(pathname)?.[1]
    const rehearsal = (typeof home === "function" ? home() : home)?.shows
      .flatMap((show) => show.nextRehearsals)
      .find((r) => r.id === answered)
    if (rehearsal) {
      const { reply } = (await request.clone().json()) as {
        reply: RehearsalDto["replies"][number]["reply"]
      }
      return json({
        ...rehearsal,
        replies: [{ memberId: "me", reply, note: "", setBy: null }],
      })
    }
    return json([])
  })
  const router = createMemoryRouter(
    [
      { path: "/app", element: <HomePage /> },
      { path: "*", element: null },
    ],
    { initialEntries: ["/app"] }
  )
  render(
    <Provider store={store}>
      <FillFreeTimeContext value={fill}>
        <RouterProvider router={router} />
      </FillFreeTimeContext>
    </Provider>
  )
  return { router, requests }
}
const title = () => screen.queryByRole("heading", { level: 1 })
const block = () => screen.queryByRole("heading", { name: "Still to do" })

const oneShow = () =>
  anOverview([
    aShow(9, { needPeople: 2, rehearsals: [aRehearsal(DAY, ["An", "Linh"])] }),
  ])

it("says what the show needs, with the reminder right there", async () => {
  open({ overview: oneShow })
  expect(
    await screen.findByRole("heading", { name: "Still to do" })
  ).toBeVisible()
  const line = screen.getByRole("link", { name: /^Thu 24 Dec: 2 of 5 haven't/ })
  expect(line).toHaveAttribute("href", "/app/shows/in-9/rehearsals?answers=r1")
  expect(
    screen.getByRole("button", { name: "Copy a reminder" })
  ).toHaveAccessibleDescription("Thu 24 Dec: 2 of 5 haven't answered")
  expect(
    screen.getByRole("link", { name: "Choose who plays" })
  ).toHaveAttribute("href", "/app/shows/in-9/lineup?todo=unassigned&cast=1")
  expect(screen.queryByRole("link", { name: /more in Club/ })).toBeNull()
})

it("names the shows when there are several, and leads to the rest", async () => {
  const busy = { needPeople: 1, notRehearsed: 1, incomplete: 1 }
  open({ overview: () => anOverview([aShow(9, busy), aShow(12, busy)]) })
  expect(
    await screen.findByRole("heading", { name: "Still to do" })
  ).toBeVisible()
  expect(
    screen.getAllByRole("listitem").filter((li) => /Show 12/.test(li.innerHTML))
  ).not.toEqual([])
  expect(
    screen.getByRole("link", { name: "And 3 more in Club" })
  ).toHaveAttribute("href", "/app/club")
})

it("waits for the overview, so that both appear together", async () => {
  open({ overview: oneShow, wait: 600 })
  await vi.advanceTimersByTimeAsync(400)
  expect(title()).toBeNull()
  await vi.advanceTimersByTimeAsync(400)
  await waitFor(() => expect(title()).toBeVisible())
  expect(block()).toBeVisible()
})

it("goes without it after a second, also when it comes later", async () => {
  open({ overview: oneShow, wait: 2500 })
  await vi.advanceTimersByTimeAsync(1500)
  await waitFor(() => expect(title()).toBeVisible())
  expect(block()).toBeNull()
  await vi.advanceTimersByTimeAsync(2000)
  expect(block()).toBeNull()
})

it("asks for nothing when the reader runs no show, and shows nothing when nothing is due", async () => {
  const { requests } = open({ overview: oneShow, managesShows: false })
  await waitFor(() => expect(title()).toBeVisible())
  expect(requests.some((r) => r.url.endsWith("/overview"))).toBe(false)
  expect(block()).toBeNull()
  cleanup()
  store.dispatch(api.util.resetApiState())
  open({ overview: () => anOverview([aShow(9)]) })
  await waitFor(() => expect(title()).toBeVisible())
  expect(block()).toBeNull()
})

const NOTHING_AHEAD: HomeDto = {
  shows: [],
  hasUpcomingAvailability: false,
  freeTimeHelp: null,
  backstage: null,
}

it("is about the club's next show for somebody who is not in it", async () => {
  const overview = anOverview([
    aShow(9, { needPeople: 2, space: { myRole: null, mySongCount: 0 } }),
  ])
  open({ overview: () => overview, home: NOTHING_AHEAD })
  await waitFor(() => expect(title()).toHaveTextContent("Show 9"))
  expect(screen.getByText("You're not in this show.")).toBeVisible()
  expect(block()).toBeVisible()
})

describe("free time that somebody else has filled in", () => {
  const help = aHelp(["Tam Lê"], {
    added: [aTime("2026-12-26", "18:00", "22:00")],
  })
  const note = () => screen.findByText("Tam Lê marked free time for you.")
  const over = [aShow(-4).space]

  it("is said on Home, whatever Home is about", async () => {
    const busy = { ...aHome(oneShow()), freeTimeHelp: help }
    const nothing = { ...NOTHING_AHEAD, freeTimeHelp: help }
    const homes: Parameters<typeof open>[0][] = [
      { overview: oneShow, home: busy },
      { overview: () => anOverview([aShow(9)]), home: nothing },
      { overview: () => anOverview([]), home: nothing, spaces: over },
      { overview: () => anOverview([]), home: nothing, spaces: [] },
    ]
    for (const home of homes) {
      open(home)
      expect(await note()).toBeVisible()
      expect(screen.getByText("Added: Sat 26 Dec evening")).toBeVisible()
      cleanup()
      store.dispatch(api.util.resetApiState())
    }
  })

  it("says that it is saved once the reader agrees, and takes the keyboard to where it was", async () => {
    let home: HomeDto = { ...aHome(oneShow()), freeTimeHelp: help }
    const { requests } = open({ overview: oneShow, home: () => home })
    await note()
    home = { ...home, freeTimeHelp: null }
    const right = screen.getByRole("button", { name: "That's right" })
    right.focus()
    fireEvent.click(right)
    await waitFor(() => expect(right).not.toBeInTheDocument())
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1)
    await waitFor(() =>
      expect(
        screen.getAllByRole("status").map((region) => region.textContent)
      ).toContain("Saved")
    )
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
  })
})

it("offers to fill in the free time that the shows wait for", async () => {
  const waiting = ["An", "Me"].map(person)
  const fill = vi.fn()
  open({
    overview: () =>
      anOverview([aShow(9, { notRehearsed: 1, noFreeTime: waiting })]),
    fill,
  })
  fireEvent.click(
    await screen.findByRole("button", { name: "Mark it for them" })
  )
  expect(fill).toHaveBeenCalledWith(
    expect.objectContaining({ people: [person("An")] })
  )
})

describe("while no show is ahead", () => {
  const over = [aShow(-40), aShow(-4)].map(({ space }) => space)
  const nothing = () => anOverview([])

  it("is about the last show, and says what comes next", async () => {
    open({
      overview: nothing,
      home: NOTHING_AHEAD,
      spaces: over,
      managesShows: false,
    })
    await waitFor(() =>
      expect(title()).toHaveTextContent("Last show, 4 days agoShow -4")
    )
    expect(screen.getByText("10 songs, and you performed 1")).toBeVisible()
    expect(screen.getByRole("link", { name: "Open the show" })).toHaveAttribute(
      "href",
      "/app/shows/in--4"
    )
    expect(
      screen.getByText(
        /^You have no upcoming shows\. .* once a show admin adds you/
      )
    ).toBeVisible()
    expect(
      screen.getByRole("link", { name: "Mark my free time" })
    ).toHaveAttribute("href", "/app/me#free-time")
    expect(screen.queryByRole("link", { name: "New show" })).toBeNull()
    expect(screen.queryByText("You're not in a show yet")).toBeNull()
  })

  it("leads to the pictures of the last show once there are some", async () => {
    const now = { overview: nothing, home: NOTHING_AHEAD, spaces: over }
    open({ ...now, withPictures: ["in--4"] })
    expect(
      await screen.findByRole("link", { name: "See the pictures" })
    ).toHaveAttribute("href", "/app/shows/in--4/pictures")
    cleanup()
    store.dispatch(api.util.resetApiState())
    const { requests } = open({ ...now, withPictures: ["in--40"] })
    await screen.findByRole("link", { name: "Open the show" })
    await waitFor(() =>
      expect(requests.some(({ url }) => url.endsWith("/pictures"))).toBe(true)
    )
    await act(async () => {})
    expect(screen.queryByRole("link", { name: "See the pictures" })).toBeNull()
  })

  it("leads to backstage pictures too when there are no others", async () => {
    open({
      ...{ overview: nothing, home: NOTHING_AHEAD, spaces: over },
      withBackstage: ["in--4"],
    })
    expect(
      await screen.findByRole("link", { name: "See the pictures" })
    ).toHaveAttribute("href", "/app/shows/in--4/pictures")
  })

  it("leads to sorting them for as long as some are left", async () => {
    const now = {
      overview: nothing,
      home: NOTHING_AHEAD,
      spaces: over,
      withPictures: ["in--4"],
    }
    const { requests } = open({ ...now, sort: aSort() })
    expect(
      await screen.findByRole("link", { name: "Sort pictures" })
    ).toHaveAttribute("href", "/app/shows/in--4/pictures/sort")
    expect(screen.queryByRole("link", { name: "See the pictures" })).toBeNull()
    // Google is not asked for a shortcut.
    expect(requests.some(({ url }) => url.includes("look="))).toBe(false)
    cleanup()
    store.dispatch(api.util.resetApiState())
    open({ ...now, sort: aSort({ state: "done" }) })
    expect(
      await screen.findByRole("link", { name: "See the pictures" })
    ).toBeVisible()
  })

  it("is so from the morning after it, when the server still sends that show", async () => {
    const yesterday = aShow(-1)
    open({
      overview: nothing,
      home: aHome(anOverview([yesterday])),
      spaces: [yesterday.space],
    })
    await waitFor(() =>
      expect(title()).toHaveTextContent("Last show, yesterday")
    )
  })

  it("lets a club admin start the next one", async () => {
    open({
      overview: nothing,
      home: NOTHING_AHEAD,
      spaces: over,
      role: "admin",
    })
    expect(
      await screen.findByRole("link", { name: "New show" })
    ).toHaveAttribute("href", "/app/shows?new=1")
  })

  it.each([
    ["after a show", over],
    ["before the first one", []],
  ])("still says who asks to join the club, %s", async (_when, spaces) => {
    open({
      overview: () => anOverview([], { requests: 3 }),
      home: NOTHING_AHEAD,
      spaces,
      role: "admin",
    })
    expect(
      await screen.findByText("3 people have asked to join the club")
    ).toBeVisible()
    expect(screen.getByRole("link", { name: "See requests" })).toHaveAttribute(
      "href",
      "/app/club/people#requests"
    )
  })

  it("says so only to somebody who was in one", async () => {
    open({ overview: nothing, home: NOTHING_AHEAD, managesShows: false })
    expect(await screen.findByText("You're not in a show yet")).toBeVisible()
  })
})

describe("the next show, without a rehearsal for the reader", () => {
  it("names the one that is booked to whoever runs the show", async () => {
    open({
      overview: () =>
        anOverview([aShow(9, { rehearsals: [aRehearsal(DAY, ["An"])] })]),
    })
    expect(
      await screen.findByText(
        /Next rehearsal: Thu 24 Dec, 09:00\. You're not needed at this one\.$/
      )
    ).toBeVisible()
    expect(screen.queryByText(/No rehearsal|No other rehearsal/)).toBeNull()
  })

  it("says that there is none only when that is so", async () => {
    open({ overview: () => anOverview([aShow(9)]) })
    expect(
      await screen.findByText(/No rehearsal is planned yet\.$/)
    ).toBeVisible()
    cleanup()
    store.dispatch(api.util.resetApiState())
    open({ overview: () => anOverview([aShow(9)]), managesShows: false })
    expect(
      await screen.findByText(/You have no upcoming rehearsals\.$/)
    ).toBeVisible()
  })

  it("stays on the poster until its day is over", async () => {
    // It began an hour ago.
    const tonight = aShow(0, { space: { eventAt: at(-HOUR) } })
    open({ overview: () => anOverview([tonight]) })
    await waitFor(() =>
      expect(title()).toHaveTextContent("The show is todayShow 0")
    )
    expect(screen.getByRole("link", { name: "Stage view" })).toBeVisible()
  })
})

it("asks about another club right here", async () => {
  open({
    overview: oneShow,
    invitations: [
      { id: "i", workspaceName: "CLB Guitar", invitedByName: "Mai" },
    ],
  })
  expect(
    await screen.findByRole("button", { name: "Join CLB Guitar" })
  ).toBeVisible()
  expect(screen.getByText("Mai invited you")).toBeVisible()
})

it("knows about what was changed in this tab, without a word from the server", async () => {
  let overview = oneShow()
  const { requests } = open({ overview: () => overview })
  await waitFor(() => expect(block()).toBeVisible())
  overview = anOverview([aShow(9)])
  await store.dispatch(
    rehearsalsApi.endpoints.deleteRehearsal.initiate({
      sid: "in-9",
      rehearsalId: "r1",
    })
  )
  await waitFor(() => expect(block()).toBeNull())
  expect(requests.filter((r) => r.url.endsWith("/overview"))).toHaveLength(2)
})

describe("Welcome, on a device that has not seen it", () => {
  const isGreeted = async (more: Partial<Parameters<typeof open>[0]>) => {
    const { router } = open({ overview: oneShow, capabilities: [], ...more })
    await waitFor(() =>
      expect(
        router.state.location.pathname === "/app/welcome" || title()
      ).toBeTruthy()
    )
    return router.state.location.pathname === "/app/welcome"
  }
  const empty = { ...aHome(anOverview([])), hasUpcomingAvailability: false }
  const newHere = { ...aHome(oneShow()), hasUpcomingAvailability: false }

  it("is for whoever has filled in nothing yet", async () => {
    expect(await isGreeted({ home: newHere })).toBe(true)
  })

  it("is not for somebody who has marked free time", async () => {
    expect(await isGreeted({})).toBe(false)
  })

  it("does not take free time from an admin for their own", async () => {
    const home = { ...aHome(oneShow()), freeTimeHelp: aHelp(["Tam Lê"]) }
    expect(await isGreeted({ home })).toBe(true)
  })

  it("is not for a club admin whose club has a show, ahead or over", async () => {
    expect(await isGreeted({ home: newHere, role: "admin" })).toBe(false)
    cleanup()
    store.dispatch(api.util.resetApiState())
    expect(await isGreeted({ home: empty, role: "admin" })).toBe(false)
  })

  it("is for a club admin whose club is only starting", async () => {
    expect(await isGreeted({ home: empty, role: "admin", spaces: [] })).toBe(
      true
    )
  })
})

describe("the next rehearsal", () => {
  const on = aRehearsal(-HOUR, ["An"])
  const mine: RehearsalDto = {
    ...on,
    spaceId: "in-9",
    note: "",
    fullCast: true,
    songIds: [],
    calledMemberIds: ["me"],
    replies: [],
    previous: null,
    changedAt: null,
    again: null,
    canSuggestTime: false,
    updatedBy: null,
    version: 1,
    updatedAt: at(0),
  }
  const link = () => screen.getAllByRole("link", { name: "See who's coming" })

  it.each([
    [11 * MINUTE, "Rehearsal starts in 11 min"],
    [3 * HOUR, "Next rehearsal, in 3 h"],
    [20 * HOUR, "Next rehearsal, tomorrow"],
  ])("says how long it is until then, %i ms before", async (left, words) => {
    const overview = anOverview([aShow(9)])
    const home = aHome(overview)
    home.shows[0].nextRehearsals = [
      { ...mine, startsAt: at(left), endsAt: at(left + HOUR) },
    ]
    open({ overview: () => overview, home })
    await waitFor(() => expect(title()).toHaveTextContent(words))
    expect(screen.getByText("You have no other rehearsals.")).toBeVisible()
  })

  it("has who is coming on the poster, and says it only once", async () => {
    const overview = anOverview([aShow(9, { rehearsals: [on] })])
    const home = aHome(overview)
    home.shows[0].nextRehearsals = [mine]
    open({ overview: () => overview, home })
    expect(await screen.findByText("Rehearsal now")).toBeVisible()
    expect(screen.getByText("2 coming, 1 late, 1 no answer")).toBeVisible()
    expect(link()).toHaveLength(1)
    expect(link()[0]).toHaveAttribute(
      "href",
      "/app/shows/in-9/rehearsals?answers=r1"
    )
    expect(block()).toBeNull()
  })

  it("puts the later ones above the songs on a phone while one waits for an answer, and leaves them there", async () => {
    const overview = anOverview([aShow(9)])
    const later = {
      ...mine,
      id: "r2",
      startsAt: at(2 * DAY),
      endsAt: at(2 * DAY + HOUR),
    }
    const said: RehearsalDto["replies"] = [
      { memberId: "me", reply: "yes", note: "", setBy: null },
    ]
    const show = (replies: RehearsalDto["replies"]) => {
      const home = aHome(overview)
      home.shows[0].nextRehearsals = [mine, { ...later, replies }]
      open({ overview: () => overview, home })
      return screen.findByRole("heading", { name: "Later rehearsals" })
    }
    const isAbove = (heading: HTMLElement) =>
      !!(
        heading.compareDocumentPosition(
          screen.getByRole("heading", { name: "Your songs" })
        ) & Node.DOCUMENT_POSITION_FOLLOWING
      )
    expect(isAbove(await show([]))).toBe(true)
    const row = screen.getAllByRole("button", { name: "Coming" }).at(-1)!
    fireEvent.click(row)
    await waitFor(() => expect(row).not.toBeInTheDocument())
    expect(
      isAbove(screen.getByRole("heading", { name: "Later rehearsals" }))
    ).toBe(true)
    cleanup()
    store.dispatch(api.util.resetApiState())
    expect(isAbove(await show(said))).toBe(false)
    cleanup()
    store.dispatch(api.util.resetApiState())
    // Two columns: both are in sight at once.
    vi.stubGlobal("matchMedia", (media: string) => ({
      matches: media === "(min-width: 64rem)",
      addEventListener() {},
      removeEventListener() {},
    }))
    expect(isAbove(await show([]))).toBe(false)
  })

  it("opens a later one from its row", async () => {
    const overview = anOverview([aShow(9)])
    const home = aHome(overview)
    home.shows[0].nextRehearsals = [
      mine,
      { ...mine, id: "r2", startsAt: at(2 * DAY), endsAt: at(2 * DAY + HOUR) },
    ]
    open({ overview: () => overview, home })
    expect(
      await screen.findByRole("link", { name: /^Fri 25 Dec.*09:00–10:00$/ })
    ).toHaveAttribute("href", "/app/shows/in-9/rehearsals?answers=r2")
  })

  it("says beside the answer which other time the reader has suggested, on the poster and in the rows", async () => {
    const overview = anOverview([aShow(9)])
    const home = aHome(overview)
    const suggested = (id: string, ahead: number): RehearsalDto => ({
      ...mine,
      id,
      startsAt: at(ahead * DAY),
      endsAt: at(ahead * DAY + HOUR),
      replies: [{ memberId: "me", reply: "no", note: "", setBy: null }],
      again: aPoll(
        [
          aPollTime(5, [says("me", "yes")], {
            suggestedBy: { memberId: "me", name: "Me" },
            canRemove: true,
          }),
        ],
        { id, spaceId: "in-9", state: "asked", answerBy: "" }
      ),
    })
    home.shows[0].nextRehearsals = [suggested("r1", 1), suggested("r2", 2)]
    open({ overview: () => overview, home })
    expect(
      await screen.findAllByText(/^You suggested Mon 28 Dec/)
    ).toHaveLength(2)
    const [, inRow] = screen.getAllByRole("button", { name: "Take it back" })
    // It is no question for everybody.
    expect(screen.queryByText("A new time is being chosen.")).toBeNull()
    fireEvent.click(inRow)
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute(
        "href",
        "/app/shows/in-9/rehearsals?answers=r2"
      )
    )
  })

  it("says that it may get another time", async () => {
    const overview = anOverview([aShow(9)])
    const home = aHome(overview)
    const again = aPoll([aPollTime(5)], { id: "r1", spaceId: "in-9" })
    home.shows[0].nextRehearsals = [
      { ...mine, startsAt: at(DAY), endsAt: at(DAY + HOUR), again },
      {
        ...mine,
        id: "r2",
        startsAt: at(2 * DAY),
        endsAt: at(2 * DAY + HOUR),
        again: { ...again, id: "r2" },
      },
    ]
    open({ overview: () => overview, home })
    expect(
      await screen.findAllByText("A new time is being chosen.")
    ).toHaveLength(2)
  })

  it("keeps the line when the poster is about something else", async () => {
    const overview = anOverview([aShow(9), aShow(12, { rehearsals: [on] })])
    open({ overview: () => overview })
    await waitFor(() => expect(block()).toBeVisible())
    expect(link()[0]).toHaveAttribute(
      "href",
      "/app/shows/in-12/rehearsals?answers=r1"
    )
    expect(link()).toHaveLength(1)
  })
})

describe("in the reader's language", () => {
  /** One of everything: a rehearsal today that needs answers, a later one at the same time as another, songs, shows. */
  const busy = () => {
    const overview = anOverview([
      aShow(9, { needPeople: 2, notRehearsed: 1, incomplete: 1 }),
      aShow(12, { needPeople: 1 }),
    ])
    const home = aHome(overview)
    home.hasUpcomingAvailability = false
    const rehearsal = (id: string, sid: string, start: number) =>
      ({
        ...aRehearsal(start),
        id,
        spaceId: sid,
        note: "",
        fullCast: id === "r1",
        songIds: [],
        calledMemberIds: ["me"],
        replies: [],
        previous: null,
        changedAt: null,
        again: null,
        canSuggestTime: false,
        updatedBy: null,
        version: 1,
        updatedAt: at(0),
      }) satisfies RehearsalDto
    home.shows[0].nextRehearsals = [
      rehearsal("r1", "in-9", 3 * HOUR),
      rehearsal("r2", "in-9", 2 * DAY),
    ]
    home.shows[1].nextRehearsals = [rehearsal("r3", "in-12", 2 * DAY)]
    return { overview: () => overview, home }
  }

  it("is Vietnamese from the poster to the last row", async () => {
    inVietnamese()
    open(busy())
    await waitFor(() =>
      expect(title()).toHaveTextContent("Buổi tập tới, 3 giờ nữaThứ Tư 12:00")
    )
    expect(document.title).toBe("Trang chủ · Lossify")
    expect(screen.getByText("Ngày 23/12, tập đến 14:00")).toBeVisible()
    for (const name of [
      "Việc cần làm",
      "Bài của bạn",
      "Các buổi tiếp theo",
      "Chương trình của bạn",
    ])
      expect(screen.getByRole("heading", { name })).toBeVisible()
    expect(screen.getByText("Trùng giờ với buổi tập Show 12.")).toBeVisible()
  })

  it("leaves no text behind in the code", async () => {
    act(() => putTexts("en", marked(en)))
    open(busy())
    await waitFor(() => expect(title()).toBeVisible())
    await waitFor(() => expect(unmarked(document.body)).not.toEqual([]))
    // Names of shows and places.
    expect(
      unmarked(document.body).filter(
        (text) => !/^,? ?(Show \d+|Phòng CLB)/.test(text)
      )
    ).toEqual([])
    cleanup()
    store.dispatch(api.util.resetApiState())
    for (const role of ["admin", "member"] as const) {
      open({
        overview: () => anOverview([]),
        home: NOTHING_AHEAD,
        role,
        spaces: [aShow(-4).space],
      })
      await waitFor(() => expect(title()).toBeVisible())
      expect(unmarked(document.body)).toEqual(["Show -4", ", Main Hall"])
      cleanup()
      store.dispatch(api.util.resetApiState())
    }
  })
})

describe("what the reader brings", () => {
  // What Home reads again after an answer comes before the clock changes. The store would wait for its frame for ever.
  afterEach(() => act(() => vi.advanceTimersByTimeAsync(500)))

  const aThing = (
    name: string,
    answer: HomeThingDto["answer"] = null,
    changes: Partial<HomeThingDto> = {}
  ): HomeThingDto => ({ name, note: "", answer, setBy: null, ...changes })
  const homeWith = (
    ...shows: [days: number, things: HomeThingDto[], bringBy?: string][]
  ): HomeDto => {
    const home = aHome(anOverview(shows.map(([days]) => aShow(days))))
    home.shows.forEach((show, i) => {
      show.gear = { bringBy: shows[i][2] ?? null, things: shows[i][1] }
    })
    return home
  }
  const quiet = { overview: () => anOverview([]), managesShows: false }
  const question = (name: string) =>
    screen.queryByRole("group", { name: `Can you bring ${name}?` })
  const plain = (text: string | null) => text?.replaceAll("\u00a0", " ")

  it("asks from the moment somebody has chosen them, and the answer stays there to change", async () => {
    const { requests } = open({
      ...quiet,
      home: homeWith([20, [aThing("Cajon"), aThing("Bass", "yes")]]),
    })
    expect(
      await screen.findAllByRole("heading", { name: "Gear to bring" })
    ).toHaveLength(2)
    expect(question("Cajon")).toBeVisible()
    expect(question("Bass")).toBeNull()
    const later = screen.getByRole("link", { name: /Bass/ })
    expect(later).toHaveAttribute("href", "/app/shows/in-20/lineup/gear")
    await act(
      async () =>
        void fireEvent.click(
          screen.getByRole("button", { name: "I can bring it" })
        )
    )
    expect(screen.getByText("You're bringing it")).toBeVisible()
    const saved = requests.find((r) => r.method === "PUT")!
    expect(new URL(saved.url).pathname).toBe("/api/spaces/in-20/gear/me")
    expect(await saved.json()).toEqual({
      thing: "Cajon",
      answer: "yes",
      eventAt: at(20 * DAY + 10 * HOUR),
    })
  })

  it("asks again about an answer that an admin wrote down", async () => {
    open({
      ...quiet,
      home: homeWith([
        20,
        [aThing("Cajon", "yes", { setBy: { memberId: "lan", name: "Lan" } })],
      ]),
    })
    expect(
      await screen.findByText("Lan added your answer: You can bring it")
    ).toBeVisible()
  })

  it("says from the day before what to pack, and by when", async () => {
    open({
      ...quiet,
      home: homeWith(
        [
          1,
          [aThing("Keyboard", "yes", { note: "with stand" }), aThing("Cajon")],
          at(DAY + 7 * HOUR),
        ],
        [20, [aThing("Bass", "yes")]]
      ),
    })
    await waitFor(() => expect(title()).toBeVisible())
    const pack = screen.getByRole("link", { name: "See the list" })
    expect(pack).toHaveAttribute("href", "/app/shows/in-1/lineup/gear")
    expect(plain(pack.closest("li")!.textContent)).toBe(
      "Bring Keyboard (with stand) to Main Hall by 16:00 tomorrow.See the list"
    )
    expect(question("Cajon")).toBeVisible()
  })

  it("names the show when the poster is about another one", async () => {
    const home = homeWith(
      [1, [aThing("Keyboard", "yes")], at(DAY + 7 * HOUR)],
      [20, []]
    )
    home.shows[1].nextRehearsals = [
      {
        id: "r",
        spaceId: "in-20",
        startsAt: at(3 * HOUR),
        endsAt: at(5 * HOUR),
        location: "Phòng CLB",
        note: "",
        fullCast: true,
        songIds: [],
        calledMemberIds: ["me"],
        replies: [],
        previous: null,
        changedAt: null,
        again: null,
        canSuggestTime: false,
        updatedBy: null,
        version: 1,
        updatedAt: at(0),
      },
    ]
    open({ ...quiet, home })
    await waitFor(() => expect(title()).toBeVisible())
    const pack = screen.getByRole("link", { name: "See the list" })
    expect(plain(pack.closest("li")!.textContent)).toBe(
      "Show 1Bring Keyboard to Main Hall by 16:00 tomorrow.See the list"
    )
  })

  it("says nothing about a show that is over, or to somebody who brings nothing", async () => {
    open({
      ...quiet,
      home: homeWith([-1, [aThing("Cajon")]], [9, [aThing("Bass", "no")]]),
    })
    await waitFor(() => expect(title()).toBeVisible())
    expect(screen.queryByText("Gear to bring")).toBeNull()
    expect(screen.queryByRole("link", { name: "See the list" })).toBeNull()
  })

  it("says it in Vietnamese", async () => {
    inVietnamese()
    open({
      ...quiet,
      home: homeWith([0, [aThing("Cajon", "yes")], at(7 * HOUR)]),
    })
    expect(
      await screen.findByRole("link", { name: "Xem danh sách" })
    ).toBeVisible()
    expect(plain(screen.getByText(/Cajon/).textContent)).toBe(
      "Hôm nay mang Cajon đến Main Hall trước 16:00."
    )
  })
})

describe("backstage pictures", () => {
  const about = (more: Partial<HomeBackstageDto> = {}): HomeBackstageDto => ({
    spaceId: "in-9",
    isNow: true,
    mayAdd: true,
    wantsStage: false,
    count: 3,
    pictures: [{ id: "a", addedAt: at(-HOUR), isOwn: false }],
    paused: null,
    ...more,
  })
  const withRow = (more?: Partial<HomeBackstageDto>) =>
    open({
      overview: () => anOverview([aShow(9), aShow(12)]),
      home: {
        ...aHome(anOverview([aShow(9), aShow(12)])),
        backstage: about(more),
      },
      managesShows: false,
    })
  const row = () => screen.queryByRole("region", { name: "Backstage" })

  it("stand under the poster while something is on", async () => {
    withRow()
    expect(
      await screen.findByRole("button", {
        name: "Backstage, see the new picture",
      })
    ).toBeVisible()
    expect(screen.getByRole("link", { name: "Take a picture" })).toBeVisible()
  })

  it("name their show when the poster is about another one", async () => {
    withRow({ spaceId: "in-12" })
    expect(await screen.findByText("Show 12, 1 new picture")).toBeVisible()
  })

  it("stay where they are once the last new one was looked at", async () => {
    withRow({ isNow: false })
    await screen.findByText("1 new picture")
    act(() => markSeen("in-9", at(0)))
    expect(screen.getByText("3 pictures")).toBeVisible()
  })

  it("only come up afterwards when something is new", async () => {
    withRow({ isNow: false, pictures: [] })
    await waitFor(() => expect(title()).toBeVisible())
    expect(row()).toBeNull()
  })
})

describe("a rehearsal whose time is being chosen", () => {
  const answered = aPollTime(5, [
    says("me", "yes"),
    says("an", "yes"),
    says("lan", "yes"),
  ])
  const openOne = (canSet: boolean) => {
    const overview = anOverview([
      aShow(20, {
        polls: [
          {
            id: "p",
            state: "open",
            startsAt: null,
            firstSong: "Tình Cờ",
            songs: 2,
            fullCast: false,
            times: [{ startsAt: answered.startsAt, nobodyMissing: true }],
            answerBy: "2026-12-25",
            called: 3,
            waitingFor: [],
            askedBy: [],
          },
        ],
      }),
    ])
    const home = aHome(overview)
    home.shows[0].polls = [aPoll([{ ...answered, canSet }])]
    open({ overview: () => overview, home })
  }

  it("is set above, so nothing below says once more that it waits", async () => {
    openOne(true)
    expect(
      await screen.findByRole("button", { name: "Set this time" })
    ).toBeVisible()
    expect(block()).toBeNull()
  })

  it("stays a thing to do for whoever cannot set it above", async () => {
    openOne(false)
    expect(
      await screen.findByRole("heading", { name: "Choosing a time" })
    ).toBeVisible()
    expect(
      await screen.findByRole("heading", { name: /^Set the time for/ })
    ).toBeVisible()
  })
})
