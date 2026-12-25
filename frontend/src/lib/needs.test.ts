import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"

import type { ClubOverviewDto, OverviewShowDto } from "@/contracts/api"
import { DAY, HOUR, MINUTE } from "@/contracts/logic"
import { createFormatter } from "@/lib/format"
import { en } from "@/test/setup-texts"
import { asksForGearAnswers, canWait, needsOf, type Need } from "@/lib/needs"
import {
  anOverview,
  aRehearsal,
  aShow,
  at,
  NOW,
  person,
} from "@/lib/overview.fixture"

const needs = (overview: ClubOverviewDto, meId: string | null = "me") =>
  needsOf(en.core, overview, {
    now: NOW,
    format: createFormatter(en.core.dates, "Asia/Ho_Chi_Minh"),
    meId,
  })
/** Without the spaces that hold a number and its word together. */
const plain = (text: ReactNode) => String(text).replaceAll("\u00a0", " ")
const titles = (list: Need[]) =>
  list.map((n) => (n.show ? `${n.show.name}: ${n.title}` : n.title))
const only = (overview: ClubOverviewDto, meId?: string) => {
  const list = needs(overview, meId)
  expect(list).toHaveLength(1)
  return list[0]
}

describe("the order", () => {
  it("puts 3 empty songs in 5 days before 10 empty songs in 60 days", () => {
    const list = needs(
      anOverview([aShow(60, { needPeople: 10 }), aShow(5, { needPeople: 3 })])
    )
    expect(titles(list)).toEqual([
      "Show 5: 3 of 10 songs need people",
      "Show 60: All 10 songs need people",
    ])
    expect(list.map(canWait)).toEqual([false, true])
  })

  it("asks for people first, then rehearsals, then keys and recordings", () => {
    const list = needs(
      anOverview([aShow(12, { needPeople: 1, notRehearsed: 4, incomplete: 2 })])
    )
    expect(list.map((n) => n.kind)).toEqual([
      "people",
      "rehearse",
      "incomplete",
    ])
  })

  it("puts a rehearsal that is on now before everything", () => {
    const list = needs(
      anOverview([
        aShow(1, { needPeople: 3 }),
        aShow(30, { rehearsals: [aRehearsal(-HOUR, ["An", "Linh"])] }),
      ])
    )
    expect(titles(list)).toEqual([
      "Show 30: Rehearsal now",
      "Show 1: 3 of 10 songs need people",
    ])
    expect(plain(list[0].why)).toBe(
      "Phòng CLB, until 10:00. 2 coming, 1 late, 2 no answer."
    )
    expect(list[0].action).toEqual({
      label: "See who's coming",
      to: "/app/shows/in-30/rehearsals?answers=r1",
    })
  })

  it("keeps the club's own things after what presses in a show", () => {
    const list = needs(
      anOverview([aShow(9, { needPeople: 1 })], {
        invited: 2,
        noParts: [person("An")],
        inNoShow: [person("Linh")],
        reportedAnswers: 1,
      })
    )
    expect(list.map((n) => n.kind)).toEqual([
      "people",
      "reported",
      "no-parts",
      "in-no-show",
      "invited",
    ])
    expect(list.map(canWait)).toEqual([false, false, true, true, true])
  })
})

describe("a show", () => {
  it("needs nothing when everything is settled", () => {
    expect(needs(anOverview([aShow(9)]))).toEqual([])
  })

  it("needs nothing anymore once it has started", () => {
    const started = aShow(0, {
      needPeople: 3,
      space: { eventAt: new Date(NOW - HOUR).toISOString() },
    })
    expect(needs(anOverview([started]))).toEqual([])
  })

  it("on its day only asks what can still be done that day", () => {
    const list = needs(
      anOverview([
        aShow(0, {
          needPeople: 1,
          notRehearsed: 5,
          incomplete: 5,
          noFreeTime: [person("An")],
        }),
      ])
    )
    expect(list.map((n) => n.kind)).toEqual(["people"])
    expect(list[0].why).not.toContain("learn")
  })

  it("with an empty lineup offers the ideas when there are some", () => {
    const empty = (ideaCount: number) =>
      only(anOverview([aShow(9, { space: { lineupCount: 0, ideaCount } })]))
    expect(empty(0).action).toEqual({
      label: "Add songs",
      to: "/app/shows/in-9/lineup",
    })
    expect(empty(1).why).toMatch(/^1 idea so far\. Add it to /)
    expect(empty(3).why).toMatch(/^3 ideas so far\. Add songs to /)
    expect(empty(3).action).toEqual({
      label: "Choose from the ideas",
      to: "/app/shows/in-9/ideas",
    })
  })

  it("with one person in it asks for people, unless the club has nobody else", () => {
    const alone = [aShow(9, { space: { memberCount: 1 } })]
    expect(only(anOverview(alone)).title).toBe(
      "You're the only one in this show"
    )
    expect(needs(anOverview(alone, { joined: 1 }))).toEqual([])
  })

  it("says how many songs need people in every number", () => {
    const title = (needPeople: number, lineupCount: number) =>
      only(anOverview([aShow(9, { needPeople, space: { lineupCount } })])).title
    expect(title(1, 1)).toBe("1 song needs people")
    expect(title(2, 2)).toBe("Both songs need people")
    expect(title(1, 5)).toBe("1 of 5 songs needs people")
    expect(title(5, 5)).toBe("All 5 songs need people")
  })

  it("opens the planner with the songs that are in no rehearsal", () => {
    const need = only(
      anOverview([
        aShow(9, { notRehearsed: 1, rehearsals: [aRehearsal(9 * HOUR)] }),
      ])
    )
    expect(need.title).toBe("1 song isn't in a rehearsal yet")
    expect(need.action).toEqual({
      label: "Plan a rehearsal",
      to: "/app/shows/in-9/rehearsals/new?songs=unplanned",
    })
    expect(only(anOverview([aShow(9, { notRehearsed: 4 })])).title).toBe(
      "No rehearsal is planned yet"
    )
  })

  it("asks for free time only while there is a rehearsal to plan", () => {
    const noFreeTime = [person("An")]
    expect(needs(anOverview([aShow(9, { noFreeTime })]))).toEqual([])
    const [, need] = needs(
      anOverview([aShow(9, { noFreeTime, notRehearsed: 1 })])
    )
    expect(need.title).toBe("1 person hasn't marked free time")
  })

  it("asks for free time once, however many shows somebody is in", () => {
    const withoutTime = (days: number, ...names: string[]) =>
      aShow(days, { notRehearsed: 1, noFreeTime: names.map(person) })
    const freeTime = (...shows: ReturnType<typeof aShow>[]) =>
      needs(anOverview(shows)).filter((n) => n.kind === "free-time")
    const [need, ...more] = freeTime(
      withoutTime(9, "Linh"),
      withoutTime(12, "Linh", "An"),
      aShow(3, { noFreeTime: [person("Bình")] })
    )
    expect(more).toEqual([])
    expect(need).toMatchObject({
      show: null,
      title: "2 people haven't marked free time",
      urgency: 9 / 20,
      action: {
        copy: expect.stringMatching(
          / rehearsals for Show 9 and Show 12\? Still waiting for An and Linh\./
        ),
      },
      fill: [person("An"), person("Linh")],
    })
    const crowd = Array.from({ length: 13 }, (_, i) => `P${i}`)
    expect(freeTime(withoutTime(9, ...crowd))[0].action).toEqual({
      copy: expect.stringMatching(/^Hi everyone\. /),
    })
  })

  it("offers to fill it in for everybody but the reader", () => {
    const missing = (...names: string[]) =>
      needs(
        anOverview([
          aShow(9, { notRehearsed: 1, noFreeTime: names.map(person) }),
        ])
      ).find((n) => n.kind === "free-time")
    expect(missing("An", "Me")).toMatchObject({
      title: "2 people haven't marked free time",
      fill: [person("An")],
    })
    expect(missing("Me")?.fill ?? []).toEqual([])
  })
})

describe("two rehearsals at once", () => {
  const clash = (people: string[], called = [4, 10]) =>
    anOverview(
      [
        aShow(9, { rehearsals: [aRehearsal(2 * DAY, ["An", "Linh"])] }),
        aShow(20, {
          rehearsals: [{ ...aRehearsal(2 * DAY, ["An"]), id: "r2" }],
        }),
      ],
      {
        clashes: [
          {
            rehearsals: [
              {
                id: "r2",
                spaceId: "in-20",
                startsAt: at(2 * DAY),
                called: called[0],
              },
              {
                id: "r1",
                spaceId: "in-9",
                startsAt: at(2 * DAY),
                called: called[1],
              },
            ],
            people: people.map(person),
          },
        ],
      }
    )

  it("come before the reminders, and the one that should move has none", () => {
    const [first, ...rest] = needs(clash(["An", "Linh", "Me"]))
    expect(first).toMatchObject({
      kind: "clash",
      title: "Two rehearsals at the same time on Fri 25 Dec",
      why: "An, Linh and you are needed at both rehearsals, Show 20 and Show 9. Moving the Show 20 rehearsal affects fewer people.",
      action: {
        label: "Move one",
        to: "/app/shows/in-20/rehearsals/r2/edit",
      },
    })
    expect(titles(rest)).toEqual([
      "Show 9: Fri 25 Dec: 2 of 5 haven't answered",
    ])
  })

  it("only say which one is easier to move when it is", () => {
    const why = (...input: Parameters<typeof clash>) =>
      needs(clash(...input))[0].why
    expect(why(["An"], [5, 5])).toBe(
      "An is needed at both rehearsals, Show 20 and Show 9."
    )
    expect(why(["Me"])).toMatch(/^You are needed at both rehearsals, /)
  })
})

describe("answers", () => {
  const waiting = (names: string[], start = 2 * DAY) =>
    anOverview([aShow(20, { rehearsals: [aRehearsal(start, names)] })])

  it("names who is missing and has a reminder with all names ready", () => {
    const need = only(waiting(["An", "Linh", "Minh", "Tú"]))
    expect(need.title).toBe("Fri 25 Dec: 4 of 7 haven't answered")
    expect(need.why).toBe(
      "The rehearsal is in 2 days at 09:00. Still waiting for An, Linh and 2 more."
    )
    expect(need.action).toEqual({
      copy: `Hi everyone. There's a Show 20 rehearsal on Fri 25 Dec, 09:00–11:00. Can you come? Still waiting for An, Linh, Minh and Tú. Answer here: ${window.location.origin}/app/shows/in-20/rehearsals`,
    })
  })

  it("leaves the reader out of the reminder but not out of the count", () => {
    const need = only(waiting(["An", "Linh"]), "linh")
    expect(need.why).toContain("Still waiting for An and you.")
    expect(need.reply).toMatchObject({ id: "r1", spaceId: "in-20" })
    expect(only(waiting(["An", "Linh"])).reply).toBeUndefined()
    expect(need.action).toEqual({ copy: expect.stringMatching(/^Hi An\. /) })
  })

  it("asks the reader directly when only their answer is missing", () => {
    const need = only(waiting(["An"]), "an")
    expect(need.title).toBe("Fri 25 Dec: you haven't answered yet")
    expect(need.action).toEqual({
      label: "Answer",
      to: "/app/shows/in-20/rehearsals",
    })
  })

  it("stays quiet while the rehearsal is more than a week away", () => {
    expect(needs(waiting(["An"], 8 * DAY))).toEqual([])
  })

  it("says from a quarter of an hour before who is coming", () => {
    expect(only(waiting(["An"], 15 * MINUTE)).title).toBe("Rehearsal at 09:15")
    expect(only(waiting(["An"], 16 * MINUTE)).kind).toBe("answers")
    // Over, but the numbers on the page are from before.
    expect(needs(waiting(["An"], -2 * HOUR))).toEqual([])
  })
})

describe("the club", () => {
  it("without a show asks for one, but only people who can create it", () => {
    expect(only(anOverview([])).action).toEqual({
      label: "New show",
      to: "/app/shows?new=1",
    })
    expect(needs(anOverview([], { scope: "shows" }))).toEqual([])
  })

  it("links to exactly the people it talks about", () => {
    const list = needs(
      anOverview([aShow(9)], {
        invited: 1,
        inNoShow: [person("An"), person("Linh"), person("Me")],
      })
    )
    expect(titles(list)).toEqual([
      "2 people aren't in a show",
      "1 person hasn't joined yet",
    ])
    expect(list.map((n) => n.action)).toEqual([
      {
        label: "Add to a show",
        to: "/app/club/people?only=no-show&pick=all#members",
      },
      { label: "See who", to: "/app/club/people?only=invited#members" },
    ])
  })

  it("says who asks to join, also in a club without a show, and after what presses in one", () => {
    const list = needs(anOverview([], { requests: 2 }))
    expect(list.map((n) => n.kind)).toEqual(["requests", "no-show"])
    expect(list[0]).toMatchObject({
      show: null,
      title: "2 people have asked to join the club",
      action: { label: "See requests", to: "/app/club/people#requests" },
    })
    expect(titles(needs(anOverview([], { requests: 1 })))).toContain(
      "1 person has asked to join the club"
    )
    expect(
      needs(
        anOverview([aShow(3, { needPeople: 2 })], { requests: 9, invited: 1 })
      ).map((n) => n.kind)
    ).toEqual(["people", "requests", "invited"])
  })

  it("does not list the reader alone as somebody in no show", () => {
    expect(needs(anOverview([aShow(9)], { inNoShow: [person("Me")] }))).toEqual(
      []
    )
  })
})

it("puts planning a show before everything else in a club without one", () => {
  const list = needs(anOverview([], { reportedAnswers: 1, invited: 2 }))
  expect(list.map((n) => n.kind)).toEqual(["no-show", "reported", "invited"])
})

describe("things to bring", () => {
  const gear = (changes: Partial<OverviewShowDto["gear"]>) => ({
    bringBy: null,
    things: 8,
    here: 0,
    nobody: [],
    silent: [],
    ...changes,
  })
  const OPEN = ["Guitar", "Bass", "Dây jack"]

  it("asks for people from two weeks before, with time to borrow", () => {
    const of = (days: number, nobody = OPEN) =>
      only(anOverview([aShow(days, { gear: gear({ nobody }) })]))
    expect(of(14)).toMatchObject({
      kind: "gear",
      title: "3 things with nobody to bring them",
      why: "Choose soon, so there's time to borrow.",
      action: {
        label: "Choose who brings them",
        to: "/app/shows/in-14/lineup/gear",
      },
    })
    expect(of(14, ["Bass"]).title).toBe("Nobody's bringing Bass yet")
    expect(canWait(of(14))).toBe(false)
    expect(canWait(of(15))).toBe(true)
  })

  it("counts to the time everything has to be there, not to the show", () => {
    const need = only(
      anOverview([
        aShow(16, { gear: gear({ nobody: OPEN, bringBy: at(14 * DAY) }) }),
      ])
    )
    expect(canWait(need)).toBe(false)
  })

  it("reminds those who are silent, from a week before", () => {
    const of = (days: number, ...silent: string[]) =>
      only(
        anOverview([
          aShow(days, { gear: gear({ silent: silent.map(person) }) }),
        ])
      )
    const need = of(7, "An", "Linh")
    expect(need).toMatchObject({
      kind: "gear-answers",
      title: "2 people haven't answered about their gear",
      who: "/app/shows/in-7/lineup/gear",
    })
    expect(plain(need.why)).toBe(
      "An and Linh haven't said if they can bring it."
    )
    expect(need.action).toEqual({
      copy: expect.stringContaining("/app/shows/in-7/lineup/gear"),
    })
    expect(canWait(need)).toBe(false)
    expect(canWait(of(8, "An"))).toBe(true)
    expect([0, 1, 7, 8].map(asksForGearAnswers)).toEqual([
      false,
      true,
      true,
      false,
    ])
    expect(of(7, "Me")).toMatchObject({
      title: "You haven't answered about your gear",
      action: { label: "Answer", to: "/app/shows/in-7/lineup/gear" },
    })
  })

  it("only looks at what has arrived once the day is there", () => {
    const today = { bringBy: at(3 * HOUR), silent: [person("An")] }
    const need = only(
      anOverview([
        aShow(1, { gear: gear({ ...today, here: 3, nobody: ["Bass"] }) }),
      ])
    )
    expect(need).toMatchObject({
      kind: "gear-day",
      title: "3 of 8 things are here",
      why: "1 thing has nobody yet.",
      action: { label: "See the list" },
      urgency: 0,
    })
    expect(
      needs(anOverview([aShow(1, { gear: gear({ ...today, here: 8 }) })]))
    ).toEqual([])
  })

  it("says in words that nothing has arrived", () => {
    const today = gear({ bringBy: at(3 * HOUR) })
    expect(only(anOverview([aShow(1, { gear: today })])).title).toBe(
      "Nothing is here yet"
    )
  })

  it("says nothing about a list without things", () => {
    expect(
      needs(anOverview([aShow(0, { gear: gear({ things: 0 }) })]))
    ).toEqual([])
  })
})
