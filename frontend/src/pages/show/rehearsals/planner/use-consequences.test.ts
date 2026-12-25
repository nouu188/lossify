import { renderHook } from "@testing-library/react"
import { expect, it } from "vitest"

import type { RehearsalDto, SongDto, SpaceMemberDto } from "@/contracts/api"
import {
  useConsequences,
  type PlannerData,
} from "@/pages/show/rehearsals/planner/use-consequences"
import { valuesFromRehearsal } from "@/pages/show/rehearsals/rehearsal-model"

const timeZone = "Asia/Ho_Chi_Minh"
const reply = (memberId: string, answer: "yes" | "no") => ({
  memberId,
  reply: answer,
  note: "",
  setBy: null,
})
const rehearsal = {
  id: "r1",
  spaceId: "s1",
  startsAt: "2030-12-03T12:00:00.000Z",
  endsAt: "2030-12-03T14:00:00.000Z",
  location: "Phòng CLB",
  note: "",
  fullCast: true,
  songIds: [],
  calledMemberIds: ["tam", "an", "thu"],
  // "left" answered and is not in the show any more.
  replies: [
    reply("tam", "yes"),
    reply("an", "yes"),
    reply("thu", "no"),
    reply("left", "yes"),
  ],
  version: 1,
} as unknown as RehearsalDto
const values = valuesFromRehearsal(rehearsal, timeZone)

const askedAgain = (
  changes: Partial<typeof values>,
  { meId = "tam", replies = rehearsal.replies, of = rehearsal } = {}
) => {
  const data = {
    space: { id: "s1", eventAt: "2030-12-24T12:00:00.000Z", lineup: [] },
    rehearsal: { ...of, replies },
    ...{ rehearsals: [of], polls: [] },
    otherShows: [],
    songById: new Map<string, SongDto>(),
    memberById: new Map(
      ["tam", "an", "thu"].map((id) => [id, {} as SpaceMemberDto])
    ),
    showNames: new Map(),
    freeTime: { slotsByMember: new Map(), knownUntil: Infinity },
    meId,
    now: Date.parse("2030-12-01T12:00:00.000Z"),
    timeZone,
  } as unknown as PlannerData
  return renderHook(() => useConsequences(data, { ...values, ...changes }))
    .result.current.askedAgain
}

it("asks nobody again while time and place stay", () => {
  expect(askedAgain({})).toBe(0)
  expect(askedAgain({ note: "Bring cables", location: "Phòng CLB " })).toBe(0)
})

it("asks everybody again after a move, except whoever moves it and is coming", () => {
  expect(askedAgain({ start: "20:00", end: "22:00" })).toBe(2)
  expect(askedAgain({ location: "Studio B2" })).toBe(2)
  // A show admin who is not called, and one who can't come at the old time.
  expect(askedAgain({ start: "18:30" }, { meId: "duy" })).toBe(3)
  expect(askedAgain({ start: "18:30" }, { meId: "thu" })).toBe(3)
})

it("asks nobody again when a rehearsal that has been is put right", () => {
  const past = {
    ...rehearsal,
    startsAt: "2030-11-20T12:00:00.000Z",
    endsAt: "2030-11-20T14:00:00.000Z",
  }
  const was = valuesFromRehearsal(past, timeZone)
  expect(askedAgain({ ...was, location: "Studio B2" }, { of: past })).toBe(0)
  expect(askedAgain({ ...was, date: "2030-12-05" }, { of: past })).toBe(2)
})
