import { describe, expect, it } from "vitest"

import { createFormatter } from "@/lib/format"
import { en } from "@/test/setup-texts"
import {
  aiAnswer,
  allowanceSentence,
  freeTimeAnswer,
  isShort,
  joinedAnswer,
  loadAnswer,
  partsAnswer,
  partsByNeed,
  readinessAnswer,
  rehearsalsAnswer,
  restSentence,
  timeToPlan,
  type Answer,
} from "@/pages/club/charts/sentences"
import { freeCells, part, stats } from "@/pages/club/charts/stats.fixture"

const format = createFormatter(en.core.dates, "Asia/Ho_Chi_Minh")
const t = en.club.charts
const PERIOD = { range: "weeks", bins: 8 } as const
const said = (answer: Answer) =>
  [answer.headline, answer.text].filter(Boolean).join(" | ")

describe("how ready each show is", () => {
  const show = (
    ready: number,
    nearly: number,
    learning: number,
    unsaid: number
  ) =>
    said(
      readinessAnswer(
        t,
        [{ ...stats.readiness[0], ready, nearly, learning, unsaid }],
        "club",
        () => 12
      )
    )

  it("answers for the next show", () => {
    expect(show(12, 8, 6, 4)).toBe(
      "12 of 30 ready | Tình Ca Đêm Đông, in 12 days. 4 answers are still missing."
    )
    expect(show(0, 1, 0, 1)).toBe(
      "0 of 2 ready | Tình Ca Đêm Đông, in 12 days. 1 answer is still missing."
    )
    expect(show(1, 1, 0, 0)).toBe(
      "1 of 2 ready | Tình Ca Đêm Đông, in 12 days."
    )
  })

  it("says when all are ready and when nobody has said anything", () => {
    expect(show(3, 0, 0, 0)).toMatch(/^All ready \|/)
    expect(show(0, 0, 0, 3)).toMatch(/^No answers yet \|/)
  })

  it("draws nothing without people on songs", () => {
    const club = readinessAnswer(t, [], "club", () => 12)
    expect(club.headline).toBeUndefined()
    expect(club.text).toContain("in the upcoming shows")
    expect(readinessAnswer(t, [], "shows", () => 12).text).toContain(
      "in your upcoming shows"
    )
  })
})

describe("when people are free", () => {
  const next = (people: number, later = people, booked = [0, 0]) =>
    [people, later].map((count, i) => ({
      startsAt: ["2026-12-25T12:00:00.000Z", "2027-01-01T12:00:00.000Z"][i],
      people: count,
      booked: booked[i],
    }))
  const free = (
    times: ReturnType<typeof next>,
    members: number,
    marked = members,
    scope: "club" | "shows" = "club"
  ) =>
    freeTimeAnswer(
      t,
      {
        scope,
        freeTime: {
          people: members,
          marked,
          cells: freeCells(() => 1),
          best: {
            weekday: 5,
            fromHour: 19,
            toHour: 21,
            people: (times[0].people + times[1].people) / 2,
            next: times,
          },
        },
      },
      format.dayOf
    )

  it("names the two hours and counts", () => {
    expect(said(free(next(18), 24))).toBe(
      "Friday, 19:00–21:00 | 18 of 24 people are free on Fri 25 Dec, and as many on Fri 1 Jan. No other two-hour slot has more people free."
    )
    expect(free(next(1), 1).text).toMatch(/only 1 person is counted here\.$/)
    expect(free(next(5), 9, 9, "shows").text).toMatch(
      /^5 of 9 people in your shows are free on /
    )
  })

  it("gives both days when they differ, never half a person", () => {
    expect(free(next(17, 18), 24).text).toMatch(
      /^17 of 24 people are free on Fri 25 Dec, and 18 on Fri 1 Jan\./
    )
    expect(free(next(0, 1), 24).text).toMatch(
      /^1 of 24 people is free on Fri 1 Jan, and nobody on Fri 25 Dec\./
    )
  })

  it("says what is booked then, and plans on the first day without a rehearsal", () => {
    expect(free(next(9, 9, [2, 0]), 9).text).toContain(
      " Fri 25 Dec already has 2 rehearsals at that time."
    )
    expect(free(next(9, 9, [1, 1]), 9).text).toContain(
      "Both days already have a rehearsal"
    )
    const [soon, later] = next(9).map((time) => time.startsAt)
    expect(timeToPlan(next(9))).toBe(soon)
    expect(timeToPlan(next(9, 9, [1, 0]))).toBe(later)
    expect(timeToPlan(next(9, 9, [1, 1]))).toBe(soon)
    expect(timeToPlan(next(0, 9))).toBe(later)
  })

  it("does not hide that people without free time count as not free", () => {
    expect(free(next(2), 5).note).toBeUndefined()
    expect(free(next(2), 5, 4).note).toBe(
      "1 person hasn't marked free time and is counted as not free."
    )
    expect(free(next(2), 5, 3).note).toBe(
      "2 people haven't marked free time and are counted as not free."
    )
  })

  it("draws nothing when nobody marked anything, or never two hours", () => {
    const without = (marked: number) =>
      freeTimeAnswer(
        t,
        { ...stats, freeTime: { ...stats.freeTime, best: null, marked } },
        format.dayOf
      )
    expect(without(0)).toEqual({
      text: "Nobody has marked free time for the next 14 days.",
    })
    // 19:30 to 21:30 are two hours, but not two whole ones.
    expect(without(2)).toEqual({
      text: "Nobody is free for two hours in a row between 07:00 and 22:00 in the next 14 days. This only counts from the full hour, for example 19:00–21:00.",
    })
  })
})

describe("which parts are short", () => {
  it("puts short parts first, the one with most songs for each person on top", () => {
    expect(partsByNeed(stats.parts).map((p) => p.name)).toEqual([
      "Drums",
      "Bass",
      "Backing vocals",
      "Acoustic guitar",
      "Vocals",
      "Keyboard",
      "Violin",
    ])
    const nobodyCan = [part("Bass", 9, 4, 1), part("Cajon", 1, 1, 0)]
    expect(partsByNeed(nobodyCan)[0].name).toBe("Cajon")
  })

  it("names them and explains the worst", () => {
    const answer = partsAnswer(t, stats.parts, "club")
    expect(said(answer)).toBe(
      "Not enough people for Drums | 8 songs need Drums, and 1 person can do it. 3 songs have nobody yet."
    )
    expect(answer.note).toMatch(
      /^Not enough means more than 3 songs for each person who can do the part\. This includes/
    )
    expect(said(partsAnswer(t, [part("Cajon", 1, 1, 0)], "club"))).toBe(
      "Not enough people for Cajon | 1 song needs Cajon, and nobody can do it yet. This song has nobody yet."
    )
    expect(partsAnswer(t, [part("Bass", 7, 7, 2)], "club").text).toBe(
      "7 songs need Bass, and 2 people can do it. None of these songs has anyone yet."
    )
    const many = ["A", "B", "C", "D"].map((name) => part(name, 4, 1, 1))
    expect(partsAnswer(t, many, "club").headline).toBe(
      "Not enough people for A, B and 2 more"
    )
  })

  it("does not call a part short while there are three songs or fewer for each person", () => {
    expect(isShort(part("Bass", 6, 1, 2))).toBe(false)
    expect(isShort(part("Bass", 7, 1, 2))).toBe(true)
    expect(isShort(part("Bass", 7, 0, 2))).toBe(false)
  })

  it("asks to choose somebody when there are enough people", () => {
    const keyboard = part("Keyboard", 8, 3, 6)
    expect(partsAnswer(t, [keyboard], "club")).toEqual({
      headline: "3 songs need Keyboard",
      text: "6 people can do it, so you only have to choose.",
    })
    expect(
      partsAnswer(t, [part("Bass", 2, 1, 6), keyboard], "club").text
    ).toContain("Some songs also need Bass.")
    expect(said(partsAnswer(t, [part("Vocals", 4, 0, 1)], "shows"))).toBe(
      "Every part has someone | This counts the setlists of your upcoming shows."
    )
  })

  it("draws nothing when no song has parts", () => {
    expect(
      partsAnswer(t, [part("Rap", 0, 0, 2)], "club").headline
    ).toBeUndefined()
  })
})

describe("who is on many songs", () => {
  const people = (...songs: number[]) =>
    songs.map((n, i) => ({
      ...stats.load[0],
      memberId: `${i}`,
      name: `P${i}`,
      songs: n,
    }))
  const load = (songs: number[], without = 0) =>
    said(loadAnswer(t, people(...songs), without, "club"))

  it("counts who is on many, and names who has the most, never more than two", () => {
    expect(load([7, 5, 4])).toBe(
      "2 people have 5 or more songs | P0 has 7, in 2 shows."
    )
    expect(load([5, 4])).toMatch(/^1 person has 5 or more songs/)
    expect(load([9, 9, 4])).toMatch(/P0 and P1 have 9 each\.$/)
    expect(load([9, 9, 9, 4])).toMatch(
      /3 people have 9, more than anyone else\.$/
    )
    expect(load([4, 3])).toBe(
      "Nobody has 5 or more songs | P0 has 4, in 2 shows."
    )
    expect(load([1, 1])).toMatch(/Everyone with a song has 1\.$/)
  })

  it("counts people without a song", () => {
    expect(load([2], 1)).toMatch(/ 1 person doesn't have a song yet\.$/)
    expect(load([2], 5)).toMatch(/ 5 people don't have a song yet\.$/)
    expect(loadAnswer(t, [], 3, "club").headline).toBeUndefined()
  })

  it("sums up those the short list leaves out", () => {
    expect(restSentence(t, people(3))).toBe(
      "1 more person has 3 songs. The table shows everyone."
    )
    expect(restSentence(t, people(2, 1))).toBe(
      "2 more people have 1 or 2 songs each. The table shows everyone."
    )
    expect(restSentence(t, people(5, 3, 1))).toContain("have 1 to 5 songs each")
    expect(restSentence(t, people(1, 1))).toContain("have 1 song each")
  })
})

describe("over time", () => {
  const week = (yes: number, late: number, no: number, silent: number) => ({
    ...stats.rehearsals[0],
    rehearsals: 1,
    yes,
    late,
    no,
    silent,
  })

  it("adds up the answers to rehearsals", () => {
    expect(said(rehearsalsAnswer(t, stats.rehearsals, PERIOD, "club"))).toBe(
      "People could come 132 of 183 times | This covers 14 rehearsals in the last 8 weeks. People said they'd be late 12 times, couldn't come 20 times and didn't answer 31 times."
    )
    expect(said(rehearsalsAnswer(t, [week(3, 0, 0, 0)], PERIOD, "shows"))).toBe(
      "Everyone could come, every time | This covers 1 rehearsal of your shows in the last 8 weeks."
    )
  })

  it("draws nothing while nobody has ever answered", () => {
    expect(rehearsalsAnswer(t, [week(0, 0, 0, 4)], PERIOD, "club")).toEqual({
      text: "There was 1 rehearsal in the last 8 weeks, but nobody answered. The answers people give on Home appear here.",
    })
  })

  it("draws nothing without rehearsals or without people called", () => {
    const none = { ...week(0, 0, 0, 0), rehearsals: 0 }
    expect(rehearsalsAnswer(t, [none], PERIOD, "club")).toEqual({
      text: "There were no rehearsals in the last 8 weeks.",
    })
    expect(
      rehearsalsAnswer(t, [week(0, 0, 0, 0)], PERIOD, "club").headline
    ).toBeUndefined()
  })

  it("counts who joined", () => {
    expect(said(joinedAnswer(t, stats.joined!, PERIOD))).toBe(
      "12 people joined | That's in the last 8 weeks. The club has 24 members."
    )
    const [first] = stats.joined!
    expect(
      joinedAnswer(t, [{ ...first, joined: 0, total: 9 }], PERIOD)
    ).toEqual({
      text: "Nobody joined in the last 8 weeks. The club has 9 members.",
    })
    expect(
      joinedAnswer(t, [{ ...first, joined: 1, total: 1 }], PERIOD)
    ).toEqual({
      text: "You're the only member so far.",
    })
  })

  it("counts messages to the AI", () => {
    const bins = [{ from: "2026-12-21", messages: 1 }]
    expect(said(aiAnswer(t, { bins, people: 1, monthShare: 0 }, PERIOD))).toBe(
      "1 message | That's from 1 person in the last 8 weeks."
    )
  })

  it.each([
    [0.004, "less than 1%"],
    [0.129, "12%"],
    [0.999, "99%"],
  ])("never says more of the allowance is used than is: %s", (share, words) => {
    expect(allowanceSentence(t, share)).toContain(` ${words} `)
  })

  it("says when the allowance is used up", () => {
    expect(allowanceSentence(t, 1.2)).toContain("reached its limit")
  })
})
