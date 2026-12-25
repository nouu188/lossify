import { cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ClubOverviewDto } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import {
  anOverview,
  aRehearsal,
  aShow,
  NOW,
  person,
} from "@/lib/overview.fixture"
import { openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const open = (
  overview: ClubOverviewDto,
  who: "admin" | "coordinator" = "admin"
) =>
  openClub(who, "/app/club", {
    "/overview": () => json(overview),
    "/spaces": () => json(overview.shows.map(({ space }) => space)),
  })
const heading = (name: string | RegExp, level = 2) =>
  screen.findByRole("heading", { level, name })

describe("the overview", () => {
  it("prints the most urgent thing on the poster and lists the rest", async () => {
    open(
      anOverview([aShow(5, { needPeople: 3 }), aShow(60, { needPeople: 10 })])
    )
    expect(
      await heading("Show 5, in 5 days3 of 10 songs need people")
    ).toBeVisible()
    expect(await heading("Not urgent")).toBeVisible()
    expect(await heading("All 10 songs need people", 3)).toBeVisible()
    expect(
      screen.queryByRole("heading", { level: 3, name: /^3 of 10/ })
    ).toBeNull()
  })

  it("shows four and folds the rest away", async () => {
    open(
      anOverview(
        [aShow(5, { needPeople: 3, notRehearsed: 2, incomplete: 1 })],
        { invited: 2, noParts: [person("An")], reportedAnswers: 1 }
      )
    )
    const list = (await heading("Next")).closest("section")!
    expect(within(list).getAllByRole("listitem")).toHaveLength(3)
    fireEvent.click(
      within(list).getByRole("button", { name: "See 2 more, not urgent" })
    )
    expect(within(list).getAllByRole("listitem")).toHaveLength(5)
  })

  it("sorts the rest by show, and keeps what can wait folded in each", async () => {
    const open3 = { needPeople: 3, notRehearsed: 2, incomplete: 1 }
    open(
      anOverview([
        aShow(5, open3),
        aShow(6, open3),
        aShow(17, open3),
        aShow(60, open3),
      ])
    )
    const list = (await heading("Next")).closest("section")!
    fireEvent.click(
      within(list).getByRole("button", { name: "See 7 more, sorted by show" })
    )
    const group = (name: string) =>
      within(
        within(list).getByRole("heading", { level: 3, name }).closest("li")!
      )
    // The first of its three things is among the four above.
    expect(group("Show 6").getAllByRole("listitem")).toHaveLength(1)
    expect(group("Show 17").getAllByRole("listitem")).toHaveLength(3)
    const later = group("Show 60")
    expect(later.queryAllByRole("listitem")).toHaveLength(0)
    fireEvent.click(
      later.getByRole("button", { name: "See 3 more, not urgent" })
    )
    expect(later.getAllByRole("listitem")).toHaveLength(3)
  })

  it("lets the reader answer on the poster, above the reminder for the others", async () => {
    let waiting = ["An", "Me"]
    const show = () => aShow(20, { rehearsals: [aRehearsal(2 * DAY, waiting)] })
    const sent: unknown[] = []
    openClub("admin", "/app/club", {
      "/overview": () => json(anOverview([show()])),
      "/spaces": () => json([show().space]),
      "/rehearsals/r1/me": async (request) => {
        sent.push(await request.json())
        waiting = ["An"]
        return json({ replies: [], canSuggestTime: false })
      },
    })
    const poster = await heading(
      /^Show 20, in 20 daysFri 25 Dec: 2 of 5 haven't/
    )
    expect(
      screen.getByRole("button", { name: "Copy a reminder" })
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Late" }))
    expect(await heading(/1 of 4 hasn't/)).toBe(poster)
    const [{ startsAt, endsAt, location }] = show().rehearsals
    expect(sent).toEqual([
      { reply: "late", note: "", startsAt, endsAt, location },
    ])
    expect(poster).toHaveFocus()
    expect(screen.queryByRole("button", { name: "Late" })).toBeNull()
  })

  it("does not repeat the name of the only show", async () => {
    open(anOverview([aShow(5, { needPeople: 3, notRehearsed: 2 })]))
    const row = (await heading("No rehearsal is planned yet", 3)).closest("li")!
    expect(row).not.toHaveTextContent("Show 5")
  })

  it("on the day of a show opens the stage view first", async () => {
    open(anOverview([aShow(0, { needPeople: 1 })]))
    expect(await heading("Today, 19:00Show 0")).toBeVisible()
    expect(screen.getByRole("link", { name: "Stage view" })).toHaveAttribute(
      "href",
      "/app/shows/in-0/stage"
    )
    expect(await heading("1 of 10 songs needs people", 3)).toBeVisible()
  })

  it("says so when nothing needs anybody", async () => {
    open(anOverview([aShow(9)]))
    expect(await heading("Show 9, in 9 daysNothing left to do")).toBeVisible()
    expect(screen.queryByRole("heading", { name: "Next" })).toBeNull()
  })

  it("leads a new club through its first steps", async () => {
    open(anOverview([], { joined: 1 }))
    expect(await heading("Step 1 of 3Invite people")).toBeVisible()
    const steps = (await heading("First steps")).closest("section")!
    expect(within(steps).getAllByRole("listitem")).toHaveLength(3)
    // The poster says what it takes; the list only where they are.
    expect(screen.getAllByText(/^Share the invite link/)).toHaveLength(1)
    expect(within(steps).getByText("You are here.")).toBeVisible()
    // Not twice: the steps already say that there is no show.
    expect(screen.queryByText("There are no upcoming shows")).toBeNull()
  })

  it("speaks of your shows to people who run some", async () => {
    open(
      anOverview([aShow(9, { needPeople: 1 })], { scope: "shows" }),
      "coordinator"
    )
    expect(await heading("Your show")).toBeVisible()
  })

  it("has a way on for somebody whose shows are all over", async () => {
    open(anOverview([], { scope: "shows" }), "coordinator")
    expect(await screen.findByText("You have no upcoming shows")).toBeVisible()
    expect(screen.getByRole("link", { name: "See all shows" })).toBeVisible()
  })

  it("puts a rehearsal that is on now on the poster", async () => {
    open(
      anOverview([
        aShow(9, {
          needPeople: 4,
          rehearsals: [aRehearsal(-HOUR, ["An"]), aRehearsal(2 * DAY)],
        }),
      ])
    )
    expect(await heading("Show 9, in 9 daysRehearsal now")).toBeVisible()
    expect(
      screen.getByRole("link", { name: "See who's coming" })
    ).toHaveAttribute("href", "/app/shows/in-9/rehearsals?answers=r1")
  })

  it("offers to try again when it cannot load", async () => {
    openClub("admin", "/app/club", {
      "/overview": () => json({ status: 404 }, 404),
    })
    expect(
      await screen.findByRole("button", { name: "Try again" })
    ).toBeVisible()
  })

  it("offers to fill in free time beside the reminder", async () => {
    const noFreeTime = [person("An"), person("Me")]
    open(anOverview([aShow(9, { notRehearsed: 2, noFreeTime })]))
    const item = (
      await heading("2 people haven't marked free time", 3)
    ).closest("li")!
    expect(
      within(item)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["Copy a reminder", "Mark it for them"])
  })

  it("does not offer it when only the reader is missing", async () => {
    open(
      anOverview([aShow(9, { notRehearsed: 2, noFreeTime: [person("Me")] })])
    )
    await heading(/You haven't marked free time/, 3)
    expect(
      screen.queryByRole("button", { name: "Mark it for them" })
    ).toBeNull()
  })

  it("names nobody as late or lazy: people are only listed for a reminder", async () => {
    open(anOverview([aShow(9)], { noParts: [person("An"), person("Linh")] }))
    const row = (
      await heading("2 people haven't said what they sing or play", 3)
    ).closest("li")!
    expect(
      within(row).getByRole("button", { name: "Copy a reminder" })
    ).toBeVisible()
  })
})
