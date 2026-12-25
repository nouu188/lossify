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

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type {
  ClubOverviewDto,
  ClubStatsDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { anOverview, aShow } from "@/lib/overview.fixture"
import ChartsPage from "@/pages/club/charts/charts-page"
import { freeCells, stats } from "@/pages/club/charts/stats.fixture"
import { json, stubApi } from "@/test/api"

const me = {
  user: { id: "u", name: "An", email: "an@example.org", avatarUrl: null },
  memberships: [
    {
      workspaceId: "w",
      memberId: "m0",
      role: "admin",
      timezone: "Asia/Ho_Chi_Minh",
      parts: [],
    },
  ],
}

let spaces: SpaceSummaryDto[]
let overview: ClubOverviewDto

function open(answer: (range: string) => Response) {
  stubApi((request) => {
    const url = new URL(request.url)
    if (url.pathname.endsWith("/stats"))
      return answer(url.searchParams.get("range") ?? "")
    if (url.pathname.endsWith("/overview")) return json(overview)
    return json(url.pathname.endsWith("/spaces") ? spaces : me)
  })
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ChartsPage />
      </MemoryRouter>
    </Provider>
  )
}
const show = (changed: Partial<ClubStatsDto> = {}) =>
  open(() => json({ ...stats, ...changed }))
const chart = (name: string) => screen.findByRole("figure", { name })

beforeEach(() => {
  store.dispatch(api.util.resetApiState())
  spaces = [aShow(9).space]
  overview = anOverview([], { joined: 1 })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("has the same numbers as a table, and the way back", async () => {
  show()
  const figure = within(await chart("Can people come to rehearsals?"))
  fireEvent.click(figure.getByRole("button", { name: "Show as table" }))
  expect(figure.getByRole("row", { name: "2–8 Nov 8 1 2 3 1" })).toBeVisible()
  expect(
    figure.getByRole("row", { name: "This week so far 7 1 0 2 1" })
  ).toBeVisible()
  fireEvent.click(figure.getByRole("button", { name: "Show as chart" }))
  expect(figure.queryByRole("table")).not.toBeInTheDocument()
})

it("lists eight people and keeps everybody in the table", async () => {
  show()
  const figure = within(await chart("Who has a lot of songs?"))
  expect(figure.getAllByRole("listitem")).toHaveLength(8)
  expect(
    figure.getByText(
      "3 more people have 1 or 2 songs each. The table shows everyone."
    )
  ).toBeVisible()
  fireEvent.click(figure.getByRole("button", { name: "Show as table" }))
  expect(figure.getAllByRole("row")).toHaveLength(1 + stats.load.length)
})

it("marks the best two hours in words too", async () => {
  show()
  const figure = within(await chart("When are people free?"))
  expect(figure.getAllByText(", best time")).toHaveLength(2)
  expect(
    figure.getByRole("row", { name: /^19:00 .*13 ?, best time/ })
  ).toBeVisible()
})

it("reminds and counts only those whose free time it can know", async () => {
  // 24 in the club, 18 of them in the shows that the reader runs, and these have all marked theirs.
  show({ scope: "shows", freeTime: { ...stats.freeTime, people: 18 } })
  const figure = within(await chart("When are people free?"))
  expect(figure.getByText(/of 18 people/)).toBeVisible()
  expect(figure.queryByText(/counted as not free/)).toBeNull()
  expect(figure.queryByRole("button", { name: "Copy a reminder" })).toBeNull()
  cleanup()
  store.dispatch(api.util.resetApiState())
  show({ scope: "shows", freeTime: { ...stats.freeTime, people: 20 } })
  expect(await screen.findByText(/^2 people haven't marked/)).toBeVisible()
})

it("shows the numbers of one show when somebody is at its bar", async () => {
  show()
  const figure = within(await chart("How ready is each show?"))
  expect(figure.getByText("Both shows together")).toBeVisible()
  fireEvent.focus(
    figure.getByRole("button", { name: /^Acoustic Night: 1 ready/ })
  )
  expect(figure.queryByText("Both shows together")).not.toBeInTheDocument()
  expect(figure.getAllByText("Acoustic Night")).toHaveLength(2)
})

it("gives a new club one next step instead of four empty charts", async () => {
  show({
    readiness: [],
    load: [],
    parts: [],
    freeTime: { people: 24, marked: 0, cells: freeCells(() => 0), best: null },
    joined: [{ from: "2026-12-21", joined: 1, total: 1 }],
    rehearsals: [],
    ai: null,
  })
  expect(await screen.findByText("Nothing to show yet")).toBeVisible()
  // The step its overview is at.
  expect(
    await screen.findByRole("link", { name: "Invite people" })
  ).toHaveAttribute("href", "/app/club/people#invite")
  expect(screen.queryByRole("figure")).not.toBeInTheDocument()
  expect(screen.queryByRole("heading", { name: "Over time" })).toBeNull()
})

describe("with nothing on any song ahead", () => {
  const noSongs = { readiness: [], load: [], parts: [] }
  const nobodyFree = {
    freeTime: { people: 24, marked: 0, cells: freeCells(() => 0), best: null },
  }

  it("says that no show is ahead, not that people did nothing", async () => {
    spaces = [aShow(-4).space]
    overview = anOverview([])
    show({ ...noSongs, ...nobodyFree })
    expect(await screen.findByText("There are no upcoming shows")).toBeVisible()
    expect(screen.getByRole("link", { name: "New show" })).toHaveAttribute(
      "href",
      "/app/shows?new=1"
    )
    cleanup()
    store.dispatch(api.util.resetApiState())
    overview = anOverview([], { scope: "shows" })
    show({ ...noSongs, ...nobodyFree, scope: "shows" })
    expect(await screen.findByText("You have no upcoming shows")).toBeVisible()
  })

  it("leads to the empty lineup of a new show, like the overview, and keeps the free time", async () => {
    const empty = aShow(20, { space: { lineupCount: 0 } })
    spaces = [aShow(-4).space, empty.space]
    overview = anOverview([empty])
    show(noSongs)
    expect(
      await screen.findByText("Show 20: The setlist is empty")
    ).toBeVisible()
    expect(screen.getByRole("link", { name: /^Add song/ })).toHaveAttribute(
      "href",
      "/app/shows/in-20/lineup"
    )
    await chart("When are people free?")
    expect(
      screen.queryByRole("figure", { name: "Who has a lot of songs?" })
    ).toBeNull()
  })
})

it("opens the planner at the best time, and asks for which show when there are several", async () => {
  const at = "at=2026-12-25T12:00:00.000Z"
  show()
  expect(
    await screen.findByRole("link", { name: "Plan a rehearsal" })
  ).toHaveAttribute(
    "href",
    `/app/shows/in-9/rehearsals/new?songs=unplanned&${at}`
  )
  cleanup()
  store.dispatch(api.util.resetApiState())
  // The first is over by then, and somebody else runs the last.
  spaces = [
    ...[1, 9, 20].map((days) => aShow(days).space),
    aShow(30, { space: { canManage: false } }).space,
  ]
  show()
  fireEvent.click(await screen.findByRole("button", { name: /^Plan a/ }))
  const items = await screen.findAllByRole("menuitem")
  expect(items.map((item) => item.textContent)).toEqual([
    "For Show 9",
    "For Show 20",
  ])
  expect(items[1]).toHaveAttribute(
    "href",
    `/app/shows/in-20/rehearsals/new?songs=unplanned&${at}`
  )
})

it("folds the hours before and after anybody is free", async () => {
  show({
    freeTime: {
      ...stats.freeTime,
      cells: freeCells((day, hour) =>
        day === 5 && hour > 18 && hour < 22 ? 3 : 0
      ),
    },
  })
  const figure = within(await chart("When are people free?"))
  // The days, one row for the empty hours, 19:00 to 22:00.
  expect(figure.getAllByRole("row")).toHaveLength(1 + 1 + 3)
  expect(figure.getByText("07:00–19:00, nobody is free")).toBeVisible()
  expect(
    figure.getByRole("row", { name: /^19:00 0 0 0 0 3 ?, best time/ })
  ).toBeVisible()
})

it("shows somebody's hours at night as well, without all the empty ones between", async () => {
  const marked = [0, 5, 9, 11, 23]
  show({
    freeTime: {
      ...stats.freeTime,
      cells: freeCells((day, hour) =>
        day === 6 && marked.includes(hour) ? 1 : 0
      ),
    },
  })
  const figure = within(await chart("When are people free?"))
  const [, ...rows] = figure.getAllByRole("row")
  expect(
    rows.map((row) => within(row).getByRole("rowheader").textContent)
  ).toEqual([
    "00:00",
    "01:00–05:00, nobody is free",
    "05:00",
    "06:00–09:00, nobody is free",
    "09:00",
    "10:00",
    "11:00",
    "12:00–23:00, nobody is free",
    "23:00",
  ])
})

it("says what is missing in one chart and draws nothing there", async () => {
  show({
    freeTime: { people: 24, marked: 0, cells: freeCells(() => 0), best: null },
  })
  const figure = within(await chart("When are people free?"))
  expect(figure.getByText(/^Nobody has marked free time/)).toBeVisible()
  expect(figure.getByRole("button", { name: "Copy a reminder" })).toBeVisible()
  expect(figure.queryByRole("table")).not.toBeInTheDocument()
})

it("leaves out what a coordinator does not get", async () => {
  show({ scope: "shows", joined: null, ai: null })
  await chart("Can people come to rehearsals?")
  expect(screen.getAllByRole("figure")).toHaveLength(5)
  expect(screen.queryByText(/The club has/)).not.toBeInTheDocument()
})

it("keeps the old picture while another range loads, and says so when it fails", async () => {
  let fail = true
  open((range) =>
    range === "weeks"
      ? json(stats)
      : fail
        ? json({ title: "No", status: 400, code: "internal" }, 400)
        : json({ ...stats, range: "months" })
  )
  await chart("Are new people joining?")
  fireEvent.click(screen.getByRole("button", { name: "12 months" }))
  expect(
    screen.getByRole("figure", { name: "Are new people joining?" })
  ).toBeVisible()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't load the charts for the last 12 months."
  )
  // The charts that have no range stay.
  expect(
    screen.getByRole("figure", { name: "When are people free?" })
  ).toBeVisible()
  fail = false
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await waitFor(() =>
    expect(screen.getByText(/^Each bar is one month/)).toBeVisible()
  )
})

it("opens a long list of shows and keeps the keyboard on the button", async () => {
  const [first] = stats.readiness
  show({
    readiness: Array.from({ length: 12 }, (_, i) => ({
      ...first,
      spaceId: `s${i}`,
      name: `Show ${i + 1}`,
    })),
  })
  const figure = within(await chart("How ready is each show?"))
  expect(figure.getAllByRole("link")).toHaveLength(6)
  const button = figure.getByRole("button", { name: "See all 12 shows" })
  button.focus()
  fireEvent.click(button)
  expect(figure.getAllByRole("link")).toHaveLength(12)
  expect(figure.getByRole("button", { name: "Show fewer" })).toHaveFocus()
})
