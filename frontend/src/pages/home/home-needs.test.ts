import { expect, it } from "vitest"

import type { ClubOverviewDto } from "@/contracts/api"
import { DAY } from "@/contracts/logic"
import { createFormatter } from "@/lib/format"
import { en } from "@/test/setup-texts"
import { needsOf } from "@/lib/needs"
import {
  anOverview,
  aRehearsal,
  aShow,
  NOW,
  person,
} from "@/lib/overview.fixture"
import { needsOnHome } from "@/pages/home/home-needs"

const home = (overview: ClubOverviewDto) => {
  const { shown, more } = needsOnHome(
    needsOf(en.core, overview, {
      now: NOW,
      format: createFormatter(en.core.dates, "Asia/Ho_Chi_Minh"),
      meId: "me",
    })
  )
  return [...shown.map((n) => `${n.show?.name}, ${n.kind}`), more]
}
const busy = {
  needPeople: 1,
  notRehearsed: 1,
  incomplete: 1,
  rehearsals: [aRehearsal(DAY, ["An"])],
}

it("has room for three lines, in the order of the club", () => {
  expect(home(anOverview([aShow(9, busy)]))).toEqual([
    "Show 9, answers",
    "Show 9, people",
    "Show 9, rehearse",
    1,
  ])
})

it("gives one show two of them while another needs something too", () => {
  expect(
    home(anOverview([aShow(9, busy), aShow(20, { needPeople: 1 })]))
  ).toEqual(["Show 9, answers", "Show 9, people", "Show 20, people", 2])
})

it("leaves out what can wait, what is about the club, and what Home asks the reader anyway", () => {
  expect(home(anOverview([aShow(60, { needPeople: 1 })]))).toEqual([0])
  expect(home(anOverview([aShow(9)], { reportedAnswers: 2 }))).toEqual([0])
  expect(
    home(
      anOverview([
        aShow(9, {
          rehearsals: [aRehearsal(DAY, ["Me"])],
          noFreeTime: [person("Me")],
        }),
      ])
    )
  ).toEqual([0])
})

it("counts what else is due in the club once there is a line", () => {
  expect(
    home(anOverview([aShow(9, { needPeople: 1 })], { reportedAnswers: 2 }))
  ).toEqual(["Show 9, people", 1])
})

it("does not count the next show, which Home itself asks for", () => {
  expect(home(anOverview([], { requests: 2 }))).toEqual([
    "undefined, requests",
    0,
  ])
})

it("has room for the things nobody brings beside what is more pressing", () => {
  const gear = {
    bringBy: null,
    things: 8,
    here: 0,
    nobody: ["Bass", "Cajon"],
    silent: [person("An")],
  }
  expect(
    home(
      anOverview([
        aShow(12, { rehearsals: [aRehearsal(DAY, ["An"])], gear }),
        aShow(30, { needPeople: 1 }),
      ])
    )
  ).toEqual(["Show 12, answers", "Show 12, gear", 0])
})
