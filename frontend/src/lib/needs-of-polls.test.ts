import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"

import type { ClubOverviewDto, OverviewPollDto } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { createFormatter } from "@/lib/format"
import { needsOf } from "@/lib/needs"
import {
  anOverview,
  aRehearsal,
  aShow,
  at,
  NOW,
  person,
} from "@/lib/overview.fixture"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

const plain = (text: ReactNode) => String(text).replaceAll("\u00a0", " ")
const needs = (overview: ClubOverviewDto, meId = "me", t = en.core) =>
  needsOf(t, overview, {
    now: NOW,
    format: createFormatter(t.dates, "Asia/Ho_Chi_Minh"),
    meId,
  })

/** Now is Wed 23 Dec. The first time is on Mon 28 Dec. */
const open = (more: Partial<OverviewPollDto> = {}): OverviewPollDto => ({
  id: "p",
  state: "open",
  startsAt: null,
  firstSong: "Tình Cờ",
  songs: 2,
  fullCast: false,
  times: [
    { startsAt: at(5 * DAY + 10 * HOUR), nobodyMissing: false },
    { startsAt: at(6 * DAY + 10 * HOUR), nobodyMissing: false },
  ],
  answerBy: "2026-12-26",
  called: 4,
  waitingFor: [person("Lan"), person("Duy")],
  askedBy: [],
  ...more,
})
const show = (...polls: OverviewPollDto[]) =>
  anOverview([aShow(20, { space: { name: "Tình Ca" }, polls })])

describe("a rehearsal whose time is being chosen", () => {
  it("needs nothing while there is still time to answer", () => {
    expect(needs(show(open()))).toEqual([])
  })

  it("asks for those who have said nothing from the day before the answers are due", () => {
    const [need, ...others] = needs(show(open({ answerBy: "2026-12-24" })))
    expect(others).toEqual([])
    expect(need).toMatchObject({ kind: "choosing", about: "p" })
    const { action } = need
    const message = "copy" in action ? plain(action.copy) : ""
    expect(message).toContain("Still waiting for Lan and Duy")
    expect(message).toContain("rehearsals?answers=p")
  })

  it("sends whoever is the only one missing to the question", () => {
    const [need] = needs(
      show(open({ answerBy: "2026-12-24", waitingFor: [person("Me")] }))
    )
    expect(need).toMatchObject({
      kind: "choosing",
      action: { to: "/app/shows/in-20/rehearsals?answers=p" },
    })
  })

  it("waits to be set as soon as nobody is missing, before everything but what is on now", () => {
    const [time, other] = open().times
    const list = needs(
      anOverview([
        aShow(2, { needPeople: 3 }),
        aShow(20, {
          polls: [open({ times: [time, { ...other, nobodyMissing: true }] })],
        }),
      ])
    )
    expect(list.map((need) => need.kind)).toEqual(["settle", "people"])
    // It names the day that suits, which is not the first one.
    expect(plain(list[0].why)).toContain("29")
  })

  it("waits to be set once the day is over, and says who is still missing", () => {
    const [need] = needs(show(open({ answerBy: "2026-12-22" })), "me", vi.core)
    expect(need.kind).toBe("settle")
    expect(plain(need.title)).toContain("“Tình Cờ” và 1 bài khác")
    expect(plain(need.why)).toContain("Lan và Duy")
  })

  it("has a line for each of two in one show", () => {
    const list = needs(
      show(
        open({ answerBy: "2026-12-22" }),
        open({ id: "q", firstSong: "Quá Lâu", answerBy: "2026-12-22" })
      )
    )
    expect(list.map((need) => need.about)).toEqual(["p", "q"])
  })
})

describe("another time for a rehearsal that has one", () => {
  const rehearsal = { ...aRehearsal(5 * DAY, ["Lan"]), id: "p" }

  it("says who suggests it", () => {
    const list = needs(
      show(
        open({
          state: "asked",
          startsAt: rehearsal.startsAt,
          waitingFor: [],
          askedBy: [person("Lan")],
        })
      )
    )
    expect(list.map((need) => need.kind)).toEqual(["asked"])
    expect(plain(list[0].title)).toContain("Lan")
  })

  it("reminds nobody of the old time while a new one is chosen", () => {
    const waiting = anOverview([aShow(20, { rehearsals: [rehearsal] })])
    expect(needs(waiting).map((need) => need.kind)).toContain("answers")
    const choosing = anOverview([
      aShow(20, {
        rehearsals: [rehearsal],
        polls: [open({ startsAt: rehearsal.startsAt })],
      }),
    ])
    expect(needs(choosing).map((need) => need.kind)).not.toContain("answers")
  })
})
