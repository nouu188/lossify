import { describe, expect, it } from "vitest"

import {
  addGearSchema,
  addMembersByEmailSchema,
  answerRequestsSchema,
  askToJoinSchema,
  changeGearSchema,
  createRehearsalSchema,
  createSongSchema,
  createSpaceSchema,
  gearPeopleSchema,
  LIMITS,
  songPartInputSchema,
  updateWorkspaceSchema,
} from "./api"
import { PROBLEM_WORDS } from "./problem-words"
import { asMessage, because, inWords, readWhy, why, type Because } from "./problems"

describe("a reason", () => {
  it("becomes a sentence with its values", () => {
    expect(inWords(PROBLEM_WORDS, because("sign-in"))).toBe("Sign in to continue.")
    expect(inWords(PROBLEM_WORDS, because("club/max-shows", { max: 100 }))).toBe(
      "A club can have up to 100 shows. Delete an old one first."
    )
  })

  it("travels through a schema as one string", () => {
    const message = why("field/too-long", { field: "venue", max: 120 })
    expect(readWhy(message)).toEqual({ reason: "field/too-long", values: { field: "venue", max: 120 } })
    expect(readWhy(why("song/twice"))).toEqual({ reason: "song/twice" })
    // What the server sends has its members in any order.
    expect(readWhy(asMessage({ values: { max: 1 }, reason: "part/max" }))?.values).toEqual({ max: 1 })
  })

  it("has no sentence when it is newer than the page that is open", () => {
    for (const reason of ["from/tomorrow", "toString", "constructor"])
      expect(inWords(PROBLEM_WORDS, { reason } as unknown as Because)).toBeNull()
  })

  it("is told from an ordinary text", () => {
    for (const text of ["Enter a name", "", '{"reason":', "{}"]) expect(readWhy(text)).toBeNull()
  })

  it("is what every form gets from its schema, whatever is wrong", () => {
    const id = "0198f000-0000-7000-8000-000000000000"
    const rehearsal = {
      startsAt: "2027-01-10T12:00:00Z",
      endsAt: "2027-01-10T14:00:00Z",
      location: "P.101",
      songIds: [id],
    }
    const long = "x".repeat(LIMITS.urlMax + 1)
    const seen = { memberIds: [], atVenue: false, venue: "", eventAt: rehearsal.startsAt }
    const bringing = (memberIds: string[]) => ({ choices: [{ thing: "Cajon", memberIds, seen }] })
    for (const [schema, input, reasons] of [
      [createSongSchema, { title: " ", recordingUrl: "tinh co" }, ["field/missing", "link/no-http", "link/hidden"]],
      [createSongSchema, { title: long, recordingUrl: `https://${long}` }, ["field/too-long", "link/too-long"]],
      [createSongSchema, { title: "A", chartUrl: "https://a.vn@b.vn/x" }, ["link/hidden"]],
      [createSongSchema, { title: "A", tone: long, tempo: 5 }, ["field/too-long", "tempo/range"]],
      [createSpaceSchema, { name: "", eventAt: rehearsal.startsAt, venue: long }, ["field/missing", "field/too-long"]],
      [createRehearsalSchema, { ...rehearsal, endsAt: rehearsal.startsAt }, ["time/end-first"]],
      [createRehearsalSchema, { ...rehearsal, songIds: [] }, ["song/none"]],
      [createRehearsalSchema, { ...rehearsal, songIds: Array(31).fill(id) }, ["rehearsal/max-songs"]],
      [updateWorkspaceSchema, { parts: ["Bass", "bass"] }, ["part/twice"]],
      [addMembersByEmailSchema, { emails: ["an@"] }, ["email/wrong"]],
      [addMembersByEmailSchema, { emails: Array(201).fill("an@x.vn") }, ["email/max"]],
      [askToJoinSchema, { capabilities: ["Bass", "bass"], note: long }, ["part/listed-twice", "field/too-long"]],
      [answerRequestsSchema, { ids: [], answer: "accept" }, ["person/none"]],
      [songPartInputSchema, { name: "Hát bè", memberIds: Array(11).fill(id) }, ["person/max"]],
      [addGearSchema, { name: " " }, ["field/missing"]],
      [addGearSchema, { name: "🎸" }, ["field/missing"]],
      [addGearSchema, { name: long }, ["field/too-long"]],
      [changeGearSchema, { thing: "Cajon", seen, note: long }, ["field/too-long"]],
      [gearPeopleSchema, bringing([id, id]), ["person/twice"]],
      [gearPeopleSchema, bringing([0, 1, 2, 3, 4, 5].map((n) => id.slice(0, -1) + n)), ["gear/max-people"]],
    ] as const)
      expect(schema.safeParse(input).error?.issues.map((issue) => readWhy(issue.message)?.reason)).toEqual(reasons)
  })

  it("changes one thing about a piece of gear at a time", () => {
    const seen = { memberIds: [], atVenue: false, venue: "", eventAt: "2027-01-14T12:30:00Z" }
    const change = { thing: "Cajon", seen }
    expect(changeGearSchema.safeParse({ ...change, note: "" }).success).toBe(true)
    expect(changeGearSchema.safeParse(change).success).toBe(false)
    expect(changeGearSchema.safeParse({ ...change, isHere: true, atVenue: true }).success).toBe(false)
  })

  it("counts one and many", () => {
    const wait = (minutes: number) => inWords(PROBLEM_WORDS, because("too-many-tries", { wait: minutes }))
    expect(wait(1)).toBe("Too many attempts. Try again in a minute.")
    expect(wait(59)).toBe("Too many attempts. Try again in 59 minutes.")
    const section = (count: number) => inWords(PROBLEM_WORDS, because("section/not-empty", { name: "Mix", count }))
    expect(section(1)).toBe("“Mix” still has 1 song. Move or remove it first.")
    expect(section(3)).toBe("“Mix” still has 3 songs. Move or remove them first.")
  })
})
