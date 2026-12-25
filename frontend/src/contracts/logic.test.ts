import { describe, expect, it } from "vitest"

import { BACKSTAGE, DEFAULT_PARTS, INKS, LIMITS, MOTIFS, addBackstageSchema, answerPollSchema, askToJoinSchema, chooseAgainSchema, createRehearsalSchema, createSongSchema, createSpaceSchema, replyRehearsalSchema, setTimeSchema, startPollSchema, updatePollSchema, updateSongSchema } from "./api"
import {
  addDaysYmd,
  addSection,
  answerDay,
  applyChange,
  blocksToWrite,
  bringDay,
  calledMemberIds,
  callWindows,
  canPlayPart,
  cleanName,
  cleanText,
  countReadiness,
  coverFor,
  coverForShow,
  coversRange,
  deleteSection,
  distinctParts,
  endsSameDay,
  gearIsOpen,
  gearKey,
  insertSong,
  isOverForAdmins,
  isSamePlace,
  HOUR,
  isVoicePart,
  joinChanges,
  lineupNumbers,
  LogicError,
  longVoiceRuns,
  mergeIntervals,
  moveSection,
  moveSong,
  needsInstrument,
  nobodyMissing,
  normalizeText,
  orderForLessWaiting,
  partNames,
  pictureDay,
  picturesOnHome,
  rankWindows,
  rehearsalWarnings,
  removeSong,
  renameParts,
  renameSection,
  renameSongParts,
  rhythmOf,
  sameKeyRuns,
  shiftTarget,
  SHOW_ADMIN_GRACE,
  showNeeds,
  showPhase,
  songDedupeKey,
  subtractIntervals,
  tempoText,
  whyDue,
  zonedParts,
  zonedToInstant,
  type FreeTimeChange,
  type Interval,
} from "./logic"
import { why } from "./problems"

const TZ = "Asia/Ho_Chi_Minh"
const at = (ymd: string, hm: string) => zonedToInstant(ymd, hm, TZ).getTime()
const lineup = () => [
  { id: "s1", name: "Demo", songIds: ["a", "b", "c"] },
  { id: "s2", name: "Mixing", songIds: ["d"] },
  { id: "s3", name: "Encore", songIds: [] as string[] },
]

describe("the first parts of a club in the other language", () => {
  const part = (id: string, name: string, memberIds: string[] = []) => ({ id, name, memberIds })

  it("has the same part at the same place of both lists, and no name twice", () => {
    for (const list of Object.values(DEFAULT_PARTS))
      expect(new Set(list.map((name) => name.toLowerCase())).size).toBe(DEFAULT_PARTS.en.length)
    // Otherwise a name would become that of another part.
    for (const [i, name] of DEFAULT_PARTS.vi.entries()) {
      const there = (DEFAULT_PARTS.en as readonly string[]).indexOf(name)
      expect([-1, i]).toContain(there)
    }
  })

  it("renames all of them, there and back, and leaves the club's own names alone", () => {
    const list = [...DEFAULT_PARTS.en, "Sáo trúc"]
    const inVietnamese = renameParts(list, partNames("vi", list))
    expect(inVietnamese).toEqual([...DEFAULT_PARTS.vi, "Sáo trúc"])
    expect(renameParts(inVietnamese, partNames("en", inVietnamese))).toEqual(list)
  })

  it("changes nothing in a club that has them in that language already", () => {
    const list = [...DEFAULT_PARTS.vi]
    expect(renameParts(list, partNames("vi", list))).toBe(list)
  })

  it("keeps one of two names of the same part, in the club's own spelling", () => {
    const list = ["vocal", "Trống", "Drums", "hát chính"]
    const names = partNames("vi", list)
    expect(renameParts(list, names)).toEqual(["hát chính", "Trống"])
    expect(renameParts(["Drums"], names)).toEqual(["Trống"])
  })

  it("renames only the names that it is asked for", () => {
    const list = ["Hát chính", "Trống"]
    const only = [{ from: "trống", to: "Drums" }]
    expect(renameParts(list, partNames("en", list, only))).toEqual(["Hát chính", "Drums"])
  })

  it("knows the names that the English ones had before, and gives them back on the way back", () => {
    const list = ["Vocal", "Backing vocal", "Drums"]
    const inVietnamese = renameParts(list, partNames("vi", list))
    expect(inVietnamese).toEqual(["Hát chính", "Hát bè", "Trống"])
    const back = [
      { from: "Hát chính", to: "Vocal" },
      { from: "Hát bè", to: "Backing vocal" },
      { from: "Trống", to: "Drums" },
    ]
    expect(renameParts(inVietnamese, partNames("en", inVietnamese, back))).toEqual(list)
    expect(renameParts(inVietnamese, partNames("en", inVietnamese))).toEqual(["Vocals", "Backing vocals", "Drums"])
  })

  it("does not make a second part next to one that still has such a name", () => {
    const list = ["Hát chính", "Vocal"]
    expect(renameParts(list, partNames("en", list))).toEqual(["Vocal"])
  })

  it("never gives a part the name of another one, whatever it is asked for", () => {
    const list = ["Trống"]
    const only = [{ from: "Trống", to: "Violin" }]
    expect(renameParts(list, partNames("en", list, only))).toEqual(["Drums"])
  })

  it("renames the parts of a song and keeps their people and ids", () => {
    const parts = [part("1", "Vocals", ["a"]), part("2", "Bass", ["b"]), part("3", "Vocals", ["c"])]
    expect(renameSongParts(parts, partNames("vi", []))).toEqual([
      part("1", "Hát chính", ["a"]),
      part("2", "Bass", ["b"]),
      part("3", "Hát chính", ["c"]),
    ])
    expect(parts[0].name).toBe("Vocals")
  })

  it("puts the people of a part that a song has under both names together, each once", () => {
    const parts = [part("1", "Vocals", ["a", "b"]), part("2", "Hát chính", ["b", "c"])]
    expect(renameSongParts(parts, partNames("vi", []))).toEqual([part("2", "Hát chính", ["b", "c", "a"])])
  })

  it("loses nobody when they do not all fit into one part", () => {
    const full = Array.from({ length: LIMITS.membersPerPart - 1 }, (_, i) => `m${i}`)
    const parts = [part("1", "Vocals", ["a", "b", "m0"]), part("2", "Hát chính", full)]
    expect(renameSongParts(parts, partNames("vi", []))).toEqual([
      part("1", "Hát chính", ["b"]),
      part("2", "Hát chính", [...full, "a"]),
    ])
  })
})

describe("canPlayPart", () => {
  it("matches a capability inside the part name, ignoring accents and case", () => {
    expect(canPlayPart(["Guitar"], "Electric guitar")).toBe(true)
    expect(canPlayPart(["Ghi ta"], "Guitar")).toBe(false)
    expect(canPlayPart(["Hát"], "Hat")).toBe(true)
  })

  it("knows who can sing backing vocals, in both languages and under the former names", () => {
    expect(canPlayPart(["Vocals"], "Backing vocals")).toBe(true)
    expect(canPlayPart(["Hát chính"], "Hát bè")).toBe(true)
    expect(canPlayPart(["Hát chính"], "Backing vocal")).toBe(true)
    expect(canPlayPart(["Vocals"], "Backing vocal")).toBe(true)
    expect(canPlayPart(["Hát bè"], "Hát chính")).toBe(false)
    expect(canPlayPart(["Backing vocals"], "Vocals")).toBe(false)
  })

  it("keeps the other first parts apart", () => {
    for (const list of [DEFAULT_PARTS.vi, DEFAULT_PARTS.en])
      expect(list.map((can) => list.filter((part) => canPlayPart([can], part)).length)).toEqual([
        2, 1, 1, 1, 1, 1, 1, 1, 1, 1,
      ])
  })

  it("never matches an empty part or capability", () => {
    expect(canPlayPart(["Vocals"], "")).toBe(false)
    expect(canPlayPart([""], "Bass")).toBe(false)
  })
})

describe("cleanName", () => {
  it.each([
    ["  CLB \n Âm\u00a0nhạc\t ", "CLB Âm nhạc"],
    ["Ti\u0300nh Ca", "Tình Ca"],
    // Turns the rest around, and clears the screen of a terminal.
    ["Club\u202egnp.exe", "Clubgnp.exe"],
    ["\u001b[2JClub", "[2JClub"],
    ["Ban\u200b nhạc\ufeff", "Ban nhạc"],
    ["Hát 👩\u200d🎤 ❤\ufe0f", "Hát 👩\u200d🎤 ❤\ufe0f"],
    ["K\u200dPop", "KPop"],
  ])("%j", (typed, name) => expect(cleanName(typed)).toBe(name))

  it("leaves nothing of a name that cannot be seen, and the forms refuse it", () => {
    const at = { eventAt: "2027-05-01T12:00:00.000Z" }
    for (const name of ["\u200b", "\u2800", "\u3164", "\u202e \u200d", "\n\t"]) {
      expect(cleanName(name)).toBe("")
      expect(createSpaceSchema.safeParse({ ...at, name }).error?.issues[0].message).toBe(why("field/missing", { field: "show-name" }))
    }
    const show = createSpaceSchema.parse({ ...at, name: "Đêm\nNhạc", venue: "Hall\u202e A", description: "One\nTwo" })
    expect(show).toMatchObject({ name: "Đêm Nhạc", venue: "Hall A", description: "One\nTwo" })
  })
})

describe("cleanText", () => {
  it.each([
    [" Bring:\r\n\r\n- the pick\u2028- the capo\n", "Bring:\n\n- the pick\n- the capo"],
    // Chords stand above their words.
    ["C    G\tAm\nTi\u0300nh ca", "C    G\tAm\nTình ca"],
    ["Room\u202e A\nat 7\u200b pm\u0007", "Room A\nat 7 pm"],
    ["Hát 👩\u200d🎤", "Hát 👩\u200d🎤"],
    ["\u200b\u2800\n\u202e", ""],
  ])("%j", (typed, text) => expect(cleanText(typed)).toBe(text))

  it("is what the forms save, and a reason nobody can see is none", () => {
    const reply = (note: string) => replyRehearsalSchema.parse({ reply: "no", note }).note
    expect(reply("\u200b\u2800\u202e")).toBe("")
    expect(reply("Exam\u202e\nuntil 7")).toBe("Exam\nuntil 7")
  })
})

describe("text", () => {
  it("normalizes Vietnamese titles", () => {
    expect(normalizeText("  Tình Cờ!! ")).toBe("tinh co")
    expect(normalizeText("Đừng Làm Trái Tim Anh Đau")).toBe("dung lam trai tim anh dau")
    expect(songDedupeKey("Tình cờ", "Hà Anh Tuấn")).toBe(songDedupeKey("TINH CO", "ha anh tuan"))
  })
})

describe("lineup", () => {
  it("numbers by section order then position", () => {
    expect(lineupNumbers(lineup())).toEqual({ a: 1, b: 2, c: 3, d: 4 })
  })
  it("inserts at the end of the chosen section, numbering stays contiguous", () => {
    const next = insertSong(lineup(), "e", "s1")
    expect(next[0].songIds).toEqual(["a", "b", "c", "e"])
    expect(lineupNumbers(next)).toEqual({ a: 1, b: 2, c: 3, e: 4, d: 5 })
  })
  it("rejects finalizing twice and unknown sections", () => {
    expect(() => insertSong(lineup(), "a", "s2")).toThrow(LogicError)
    expect(() => insertSong(lineup(), "z", "nope")).toThrowError("section/gone")
  })
  it("moves within and across sections", () => {
    expect(moveSong(lineup(), "a", "s1", 2)[0].songIds).toEqual(["b", "c", "a"])
    const across = moveSong(lineup(), "b", "s2", 0)
    expect(across[0].songIds).toEqual(["a", "c"])
    expect(across[1].songIds).toEqual(["b", "d"])
    expect(moveSong(lineup(), "a", "s3", 99)[2].songIds).toEqual(["a"])
  })
  it("refuses to move a song that left the lineup", () => {
    try {
      moveSong(lineup(), "zzz", "s1", 0)
      throw new Error("should throw")
    } catch (e) {
      expect((e as LogicError).code).toBe("song/not-finalized")
    }
  })
  it("computes Earlier/Later targets across sections", () => {
    expect(shiftTarget(lineup(), "d", -1)).toEqual({ sectionId: "s1", index: 3 })
    expect(shiftTarget(lineup(), "c", 1)).toEqual({ sectionId: "s2", index: 0 })
    expect(shiftTarget(lineup(), "a", -1)).toBeNull()
    expect(shiftTarget(lineup(), "d", 1)).toEqual({ sectionId: "s3", index: 0 })
  })
  it("manages sections", () => {
    expect(() => addSection(lineup(), "s4", " demo ")).toThrowError("section/same-name")
    expect(addSection(lineup(), "s4", "Giao lưu").map((s) => s.name)).toEqual(["Demo", "Mixing", "Encore", "Giao lưu"])
    expect(renameSection(lineup(), "s1", "DEMO")[0].name).toBe("DEMO")
    expect(() => renameSection(lineup(), "s1", "mixing")).toThrow(LogicError)
    expect(moveSection(lineup(), "s3", 0).map((s) => s.id)).toEqual(["s3", "s1", "s2"])
    expect(() => deleteSection(lineup(), "s1")).toThrowError("section/not-empty")
    expect(deleteSection(lineup(), "s3").map((s) => s.id)).toEqual(["s1", "s2"])
    expect(removeSong(lineup(), "b")[0].songIds).toEqual(["a", "c"])
  })
})

describe("called people", () => {
  const parts = {
    a: [{ id: "p1", name: "Vocals", memberIds: ["m1", "m2"] }],
    b: [{ id: "p2", name: "Bass", memberIds: ["m3"] }, { id: "p3", name: "Vocals", memberIds: ["m1"] }],
  }
  it("unions song parts, or everyone for whole cast", () => {
    expect(calledMemberIds({ fullCast: false, songIds: ["a", "b"] }, parts, [])).toEqual(["m1", "m2", "m3"])
    expect(calledMemberIds({ fullCast: true, songIds: [] }, parts, ["m9", "m1"])).toEqual(["m1", "m9"])
  })
})

describe("time zone", () => {
  it("converts club wall time to instants", () => {
    expect(new Date(at("2026-12-03", "19:00")).toISOString()).toBe("2026-12-03T12:00:00.000Z")
    expect(zonedParts(new Date("2026-12-03T17:30:00Z"), TZ)).toMatchObject({ ymd: "2026-12-04", hm: "00:30", weekday: 5 })
  })
  it("derives the show phase from the club day", () => {
    const now = at("2026-11-29", "10:00")
    expect(showPhase(at("2026-11-28", "20:00"), now, TZ)).toBe("past")
    expect(showPhase(at("2026-12-04", "19:00"), now, TZ)).toBe("this-week")
    expect(showPhase(at("2026-12-20", "19:00"), now, TZ)).toBe("upcoming")
  })
  it("is over for its admins a day after it began", () => {
    const eventAt = at("2026-11-28", "20:00")
    expect(isOverForAdmins(eventAt, eventAt + SHOW_ADMIN_GRACE - 1)).toBe(false)
    expect(isOverForAdmins(eventAt, eventAt + SHOW_ADMIN_GRACE)).toBe(true)
  })
})

describe("availability", () => {
  it("merges overlapping and touching intervals", () => {
    expect(mergeIntervals([{ start: 5, end: 8 }, { start: 1, end: 3 }, { start: 3, end: 4 }])).toEqual([
      { start: 1, end: 4 },
      { start: 5, end: 8 },
    ])
    expect(coversRange([{ start: 0, end: 5 }, { start: 5, end: 10 }], 2, 9)).toBe(true)
    expect(coversRange([{ start: 0, end: 5 }, { start: 6, end: 10 }], 2, 9)).toBe(false)
  })
  it("takes intervals out of others", () => {
    const day = [{ start: 10, end: 20 }]
    const without = (...gone: [start: number, end: number][]) =>
      subtractIntervals(day, gone.map(([start, end]) => ({ start, end }))).map(({ start, end }) => [start, end])
    expect(without([12, 15])).toEqual([[10, 12], [15, 20]])
    expect(without([5, 12])).toEqual([[12, 20]])
    expect(without([18, 25])).toEqual([[10, 18]])
    expect(without([10, 20])).toEqual([])
    expect(without([5, 25])).toEqual([])
    expect(without()).toEqual([[10, 20]])
    // Touching is not overlapping.
    expect(without([5, 10], [20, 25])).toEqual([[10, 20]])
    expect(without([18, 19], [11, 13], [12, 14])).toEqual([[10, 11], [14, 18], [19, 20]])
  })
  it("subtracts from several intervals in any order, and joins what is left", () => {
    const list = [{ start: 30, end: 40 }, { start: 5, end: 10 }, { start: 0, end: 5 }]
    expect(subtractIntervals(list, [{ start: 8, end: 35 }])).toEqual([{ start: 0, end: 8 }, { start: 35, end: 40 }])
    expect(subtractIntervals([], list)).toEqual([])
    expect(list[0]).toEqual({ start: 30, end: 40 })
  })
})

describe("changes of free time", () => {
  type Hours = [start: number, end: number]
  const blocks = (...list: Hours[]): Interval[] => list.map(([start, end]) => ({ start, end }))
  const change = (add: Hours[], remove: Hours[]): FreeTimeChange => ({ add: blocks(...add), remove: blocks(...remove) })

  it("takes an hour out of the middle, and puts it back", () => {
    const evening = blocks([18, 22])
    const cut = applyChange(evening, change([], [[19, 20]]))
    expect(cut).toEqual(blocks([18, 19], [20, 22]))
    expect(applyChange(cut, change([[19, 20]], []))).toEqual(evening)
  })
  it("adds last, so an hour that is named in both is free", () => {
    expect(applyChange(blocks([18, 22]), change([[18, 20]], [[18, 22]]))).toEqual(blocks([18, 20]))
  })
  it("leaves nothing to write when it changes nothing", () => {
    const now = blocks([8, 12], [18, 22])
    const next = applyChange(now, change([[19, 20]], [[13, 14]]))
    expect(blocksToWrite(now, next)).toEqual({ gone: [], come: [] })
  })
  it("writes only the blocks that differ, and keeps what is known about those that go", () => {
    const now = [
      { id: "a", start: 8, end: 12 },
      { id: "b", start: 18, end: 22 },
    ]
    const { gone, come } = blocksToWrite(now, applyChange(now, change([], [[19, 20]])))
    expect(gone).toEqual([now[1]])
    expect(come).toEqual(blocks([18, 19], [20, 22]))
  })
  it("still names an hour that was marked and cleared again: whoever sends it has decided about it", () => {
    expect(joinChanges(change([[19, 20]], []), change([], [[19, 20]]))).toEqual(change([], [[19, 20]]))
    expect(joinChanges(change([], [[19, 20]]), change([[19, 20]], []))).toEqual(change([[19, 20]], []))
  })

  it("holds for any series of changes", () => {
    const HOURS = 60
    let seed = 11
    const upTo = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return Math.floor((seed / 2 ** 31) * n)
    }
    const some = (max: number) =>
      mergeIntervals(
        Array.from({ length: upTo(max) }, () => {
          const start = upTo(HOURS)
          return { start, end: start + 1 + upTo(8) }
        }),
      )
    const has = (list: Interval[], hour: number) => list.some((i) => i.start <= hour && i.end > hour)
    for (let round = 0; round < 3000; round++) {
      const before = some(6)
      let one: FreeTimeChange = { add: [], remove: [] }
      let after = before
      for (let left = 1 + upTo(6); left > 0; left--) {
        const then = { add: some(3), remove: some(3) }
        const last = after
        after = applyChange(after, then)
        one = joinChanges(one, then)
        for (let hour = 0; hour < HOURS + 9; hour++)
          if (has(after, hour) !== (has(then.add, hour) || (has(last, hour) && !has(then.remove, hour))))
            expect.unreachable(`hour ${hour} of round ${round}`)
      }
      // Folded into one it is the same as one after the other, and sent twice the same as once.
      expect(applyChange(before, one)).toEqual(after)
      expect(applyChange(after, one)).toEqual(after)
      // The server reads only the blocks that overlap or touch the hours of the request.
      const near = before.filter((b) => [...one.add, ...one.remove].some((r) => r.start <= b.end && b.start <= r.end))
      const { gone, come } = blocksToWrite(near, applyChange(near, one))
      const written = [...before.filter((b) => !gone.includes(b)), ...come].sort((a, b) => a.start - b.start)
      expect(written).toEqual(after)
    }
  })
})

describe("best times", () => {
  const evening = (ymd: string) => ({ start: at(ymd, "18:00"), end: at(ymd, "21:00") })
  it("ranks the window where everyone is free first and names who is missing", () => {
    const windows = rankWindows({
      people: [
        { memberId: "an", slots: [evening("2026-12-01"), evening("2026-12-02")] },
        { memberId: "lan", slots: [evening("2026-12-02")] },
        { memberId: "minh", slots: [evening("2026-12-01"), evening("2026-12-02")] },
      ],
      fromYmd: "2026-12-01",
      days: 3,
      durationMinutes: 120,
      timeZone: TZ,
    })
    expect(windows[0]).toMatchObject({
      start: at("2026-12-02", "18:00"),
      end: at("2026-12-02", "21:00"),
      availableIds: ["an", "lan", "minh"],
      missingIds: [],
    })
    expect(windows[1]).toMatchObject({ start: at("2026-12-01", "18:00"), missingIds: ["lan"] })
  })
  it("treats people in another rehearsal as busy", () => {
    const windows = rankWindows({
      people: [{ memberId: "an", slots: [evening("2026-12-02")] }],
      fromYmd: "2026-12-02",
      days: 1,
      durationMinutes: 60,
      timeZone: TZ,
      busy: [{ memberId: "an", start: at("2026-12-02", "18:00"), end: at("2026-12-02", "19:30") }],
    })
    expect(windows[0]).toMatchObject({ start: at("2026-12-02", "19:30"), end: at("2026-12-02", "21:00") })
  })
  it("prefers a time when a missing person is not in another rehearsal, also when it is shorter and later", () => {
    const [first, second] = rankWindows({
      people: [
        {
          memberId: "an",
          slots: [evening("2026-12-01"), { start: at("2026-12-02", "18:00"), end: at("2026-12-02", "19:00") }],
        },
        { memberId: "lan", slots: [] },
      ],
      fromYmd: "2026-12-01",
      days: 2,
      durationMinutes: 60,
      timeZone: TZ,
      busy: [{ memberId: "lan", ...evening("2026-12-01") }],
    })
    expect(first).toMatchObject({ start: at("2026-12-02", "18:00"), availableIds: ["an"], missingIds: ["lan"], busyIds: [] })
    expect(second).toMatchObject({ start: at("2026-12-01", "18:00"), missingIds: ["lan"], busyIds: ["lan"] })
  })
  it("starts a new span when somebody's other rehearsal is over, so that busyIds is right for all of it", () => {
    const windows = rankWindows({
      people: [
        { memberId: "an", slots: [evening("2026-12-02")] },
        { memberId: "lan", slots: [] },
      ],
      fromYmd: "2026-12-02",
      days: 1,
      durationMinutes: 60,
      timeZone: TZ,
      busy: [{ memberId: "lan", start: at("2026-12-02", "18:00"), end: at("2026-12-02", "19:00") }],
    })
    expect(windows).toEqual([
      { start: at("2026-12-02", "19:00"), end: at("2026-12-02", "21:00"), availableIds: ["an"], missingIds: ["lan"], busyIds: [] },
      { start: at("2026-12-02", "18:00"), end: at("2026-12-02", "19:30"), availableIds: ["an"], missingIds: ["lan"], busyIds: ["lan"] },
    ])
  })
  it("looks at the whole day, and only at the hours it is given", () => {
    const people = [
      {
        memberId: "an",
        slots: [
          { start: at("2026-12-01", "21:00"), end: at("2026-12-02", "01:00") },
          { start: at("2026-12-03", "05:30"), end: at("2026-12-03", "08:00") },
        ],
      },
    ]
    const input = { people, fromYmd: "2026-12-01", days: 3, durationMinutes: 60, timeZone: TZ }
    const starts = rankWindows(input).map(({ start, end }) => [start, end])
    expect(starts).toEqual([
      // A window ends with its day.
      [at("2026-12-01", "21:00"), at("2026-12-01", "24:00")],
      [at("2026-12-03", "05:30"), at("2026-12-03", "08:00")],
      [at("2026-12-02", "00:00"), at("2026-12-02", "01:00")],
    ])
    expect(rankWindows({ ...input, durationMinutes: 90, notBefore: at("2026-12-01", "22:30") })[0]).toMatchObject({
      start: at("2026-12-03", "05:30"),
    })
    expect(rankWindows({ ...input, dayStartHm: "08:00", dayEndHm: "21:30" })).toEqual([])
  })
  it("joins blocks that touch or overlap before it looks", () => {
    const slots = [
      { start: at("2026-12-01", "19:30"), end: at("2026-12-01", "21:00") },
      { start: at("2026-12-01", "18:00"), end: at("2026-12-01", "19:30") },
    ]
    const [window] = rankWindows({
      people: [{ memberId: "an", slots }],
      fromYmd: "2026-12-01",
      days: 1,
      durationMinutes: 180,
      timeZone: TZ,
    })
    expect(window).toMatchObject({ start: at("2026-12-01", "18:00"), end: at("2026-12-01", "21:00") })
  })
  it("knows days of 23 and of 25 hours", () => {
    const zone = "America/New_York"
    const hoursOf = (ymd: string) => {
      const midnight = (day: string) => zonedToInstant(day, "00:00", zone).getTime()
      const all = { start: midnight(ymd), end: midnight(addDaysYmd(ymd, 1)) }
      const windows = rankWindows({
        people: [{ memberId: "an", slots: [all] }],
        fromYmd: ymd,
        days: 1,
        durationMinutes: 60,
        timeZone: zone,
      })
      return windows.map(({ start, end }) => (end - start) / HOUR)
    }
    expect(hoursOf("2027-03-14")).toEqual([23])
    expect(hoursOf("2027-03-15")).toEqual([24])
    expect(hoursOf("2027-11-07")).toEqual([25])
  })
})

describe("rehearsal warnings", () => {
  it("reports double booking, busy room, not free, past and after-show", () => {
    const w = rehearsalWarnings(
      {
        spaceId: "sp",
        start: at("2026-12-02", "19:00"),
        end: at("2026-12-02", "21:00"),
        location: "Phòng CLB",
        fullCast: false,
        songIds: ["a"],
        calledMemberIds: ["an", "lan"],
      },
      {
        others: [
          { id: "r1", spaceId: "sp2", start: at("2026-12-02", "20:00"), end: at("2026-12-02", "22:00"), location: "phong clb", calledMemberIds: ["lan"] },
        ],
        slotsByMember: { an: [{ start: at("2026-12-02", "18:00"), end: at("2026-12-02", "22:00") }] },
        now: at("2026-12-03", "00:00"),
        showAt: at("2026-12-01", "19:00"),
      },
    )
    expect(w.map((x) => x.type)).toEqual(["in-past", "after-show", "double-booked", "location-busy", "not-free"])
    expect(w.find((x) => x.type === "double-booked")).toEqual({ type: "double-booked", memberIds: ["lan"], spaceId: "sp2" })
    expect(w.find((x) => x.type === "not-free")).toEqual({ type: "not-free", memberIds: ["lan"] })
  })
})

describe("backstage pictures", () => {
  it("lie at the day of the show until six in the morning", () => {
    expect(pictureDay(at("2027-01-15", "01:30"), TZ)).toBe("2027-01-14")
    expect(pictureDay(new Date(at("2027-01-15", "05:59")), TZ)).toBe("2027-01-14")
    expect(pictureDay(at("2027-01-15", "06:00"), TZ)).toBe("2027-01-15")
  })

  describe("on Home", () => {
    const events = [
      { spaceId: "show", startsAt: at("2026-12-26", "19:00") },
      { spaceId: "noon", startsAt: at("2026-12-26", "14:00"), endsAt: at("2026-12-26", "17:00") },
      { spaceId: "later", startsAt: at("2026-12-28", "09:00"), endsAt: at("2026-12-28", "11:00") },
    ]
    const on = (ymd: string, hm: string) => picturesOnHome(events, at(ymd, hm), TZ)

    it("offers a show all day from six to six, and a rehearsal from an hour before to an hour after", () => {
      expect(on("2026-12-26", "05:59")).toBeNull()
      expect(on("2026-12-26", "06:00")).toEqual({ spaceId: "show", isNow: true })
      expect(on("2026-12-27", "05:00")).toEqual({ spaceId: "show", isNow: true })
      expect(on("2026-12-28", "07:59")).toBeNull()
      expect(on("2026-12-28", "08:00")).toEqual({ spaceId: "later", isNow: true })
      expect(on("2026-12-28", "12:00")).toEqual({ spaceId: "later", isNow: true })
    })

    it("takes the one that begins nearest to now when several are on", () => {
      expect(on("2026-12-26", "14:00")?.spaceId).toBe("noon")
      expect(on("2026-12-26", "16:00")?.spaceId).toBe("noon")
      expect(on("2026-12-26", "17:00")?.spaceId).toBe("show")
    })

    it("goes on until the end of the next day, no longer as something that is on", () => {
      expect(on("2026-12-27", "06:00")).toEqual({ spaceId: "show", isNow: false })
      expect(on("2026-12-28", "05:59")).toEqual({ spaceId: "show", isNow: false })
      expect(on("2026-12-28", "06:00")).toBeNull()
      expect(on("2026-12-28", "12:01")).toEqual({ spaceId: "later", isNow: false })
      expect(on("2026-12-30", "06:00")).toBeNull()
    })
  })

  it("know the same place by its name", () => {
    for (const [a, b] of [["Hội trường A", "hoi truong a, tầng 2"], ["Nhà văn hoá", "Nhà văn hoá"]]) {
      expect(isSamePlace(a, b)).toBe(true)
      expect(isSamePlace(b, a)).toBe(true)
    }
    for (const [a, b] of [["Hội trường A", "Hội trường A2"], ["", ""], ["", "Hội trường A"]])
      expect(isSamePlace(a, b)).toBe(false)
  })

  it("come with text fields, as a form sends them", () => {
    const takenAt = new Date(at("2026-12-26", "18:42")).toISOString()
    expect(addBackstageSchema.parse({ note: "  Dây ở\nthùng 2 ", takenAt, isKept: "true" })).toEqual({
      note: "Dây ở thùng 2",
      takenAt,
      isKept: true,
    })
    // A phone with a broken clock has still taken a picture.
    expect(addBackstageSchema.parse({ takenAt: "yesterday", isKept: "false" })).toEqual({
      note: "",
      takenAt: undefined,
      isKept: false,
    })
    expect(addBackstageSchema.safeParse({ note: "x".repeat(BACKSTAGE.noteMax + 1) }).success).toBe(false)
  })
})

describe("schemas", () => {
  it("validates song input with friendly messages", () => {
    const bad = createSongSchema.safeParse({ title: "  ", recordingUrl: "youtube.com/x" })
    expect(bad.success).toBe(false)
    const messages = bad.error?.issues.map((i) => i.message)
    expect(messages).toContain(why("field/missing", { field: "song-title" }))
    expect(messages).toContain(why("link/no-http"))
    const ok = createSongSchema.parse({ title: " Tình Cờ ", recordingUrl: "" })
    expect(ok).toMatchObject({ title: "Tình Cờ", artist: "", recordingUrl: null, tone: null, notes: "" })
  })
  it("lets somebody ask to join without saying anything", () => {
    const nothing = { capabilities: [], note: null }
    expect(askToJoinSchema.parse({})).toEqual(nothing)
    expect(askToJoinSchema.parse({ note: "  " })).toEqual(nothing)
    expect(askToJoinSchema.parse({ note: " K68 " }).note).toBe("K68")
  })
  it("rejects duplicate people on one part", () => {
    const id = "0197a5f4-0000-7000-8000-000000000001"
    const r = updateSongSchema.safeParse({
      version: 1, title: "x", artist: "", recordingUrl: null, chartUrl: null, tone: null, toneChange: null, notes: "",
      parts: [{ name: "Vocals", memberIds: [id, id] }],
    })
    expect(r.success).toBe(false)
  })
  it("validates rehearsal order and songs", () => {
    const r = createRehearsalSchema.safeParse({
      startsAt: "2026-12-02T12:00:00.000Z", endsAt: "2026-12-02T11:00:00.000Z", location: "Room B", songIds: [],
    })
    expect(r.success).toBe(false)
    expect(r.error?.issues.map((i) => i.message)).toEqual([
      why("time/end-first"),
      why("song/none"),
    ])
  })
})

describe("readiness and voices", () => {
  const part = (name: string, ...memberIds: string[]) => ({ id: name, name, memberIds })

  it("counts each person once and ignores people who left the song", () => {
    const song = {
      parts: [part("Vocals", "a", "b"), part("Bass", "a", "c")],
      takes: [
        { memberId: "a", readiness: "ready" as const },
        { memberId: "gone", readiness: "ready" as const },
        { memberId: "c", readiness: "learning" as const },
      ],
    }
    expect(countReadiness(song)).toEqual({ ready: 1, nearly: 0, learning: 1, unknown: 1, total: 3 })
  })

  it("knows voice parts in English and Vietnamese", () => {
    expect(["Vocals", "Backing vocals", "Hát bè", "Ca sĩ", "Rap"].every(isVoicePart)).toBe(true)
    expect(["Bass", "Trống", "Acoustic guitar"].some(isVoicePart)).toBe(false)
  })

  it("finds people who sing three or more songs in a row, across sections", () => {
    const order = [
      { id: "s1", name: "One", songIds: ["1", "2"] },
      { id: "s2", name: "Two", songIds: ["3", "4", "5"] },
    ]
    const parts = {
      "1": [part("Vocals", "a", "b")],
      "2": [part("Vocals", "a"), part("Bass", "b")],
      "3": [part("Backing vocals", "a")],
      "4": [part("Vocals", "b")],
      "5": [part("Vocals", "b")],
    }
    expect(longVoiceRuns(order, parts)).toEqual([{ memberId: "a", songIds: ["1", "2", "3"] }])
  })

  it("gives a new show the ink the others use least", () => {
    const others = INKS.slice(0, 2).map((ink) => ({ ink, motif: "moon" as const }))
    expect(coverForShow("Tình Ca Tình Ta", []).ink).toBe(INKS[0])
    expect(coverForShow("Tình Ca Tình Ta", others).ink).toBe(INKS[2])
  })

  it("draws the same cover for the same song and spreads covers over inks and motifs", () => {
    expect(coverFor("la lung|vu")).toEqual(coverFor("la lung|vu"))
    const covers = Array.from({ length: 200 }, (_, i) => coverFor(`song ${i}`))
    expect(new Set(covers.map((c) => c.ink)).size).toBe(INKS.length)
    expect(new Set(covers.map((c) => c.motif)).size).toBe(MOTIFS.length)
  })
})

describe("less waiting around", () => {
  const p = (...memberIds: string[]) => [{ id: "x", name: "Vocals", memberIds }]
  const parts = { "1": p("a"), "2": p("b"), "3": p("a"), "4": p("b", "c") }

  it("tells each person roughly when they are needed", () => {
    const rehearsal = { start: 0, end: 400, fullCast: false, songIds: ["1", "2", "3", "4"], calledMemberIds: ["a", "b", "c"] }
    expect(callWindows(rehearsal, parts)).toEqual({
      a: { start: 0, end: 300 },
      b: { start: 100, end: 400 },
      c: { start: 300, end: 400 },
    })
    expect(callWindows({ ...rehearsal, fullCast: true, songIds: [] }, parts).c).toEqual({ start: 0, end: 400 })
  })

  it("groups songs that share people and is stable when nothing helps", () => {
    const first = orderForLessWaiting(["1", "2", "3", "4"], parts)
    expect(first.saved).toBe(2)
    expect(orderForLessWaiting(first.songIds, parts)).toEqual({ songIds: first.songIds, saved: 0 })
  })

  it("flags three neighbours in the same key", () => {
    const song = (id: string, tone: string | null) => ({ id, tone })
    expect(sameKeyRuns([song("1", "G"), song("2", "G"), song("3", "G"), song("4", null), song("5", null), song("6", null)])).toEqual([
      { tone: "G", songIds: ["1", "2", "3"] },
    ])
  })
})

describe("tempo", () => {
  it("counts compound time in dotted beats", () => {
    expect(rhythmOf("4/4")).toEqual({ beats: 4, clicksPerBeat: 1 })
    expect(rhythmOf("3/4")).toEqual({ beats: 3, clicksPerBeat: 1 })
    expect(rhythmOf("6/8")).toEqual({ beats: 2, clicksPerBeat: 3 })
    expect(rhythmOf("12/8")).toEqual({ beats: 4, clicksPerBeat: 3 })
    expect(rhythmOf(null)).toEqual({ beats: 4, clicksPerBeat: 1 })
  })
  it("says only what is known", () => {
    expect(tempoText({ tempo: 92, meter: "6/8" })).toBe("92 BPM, 6/8")
    expect(tempoText({ tempo: 92, meter: null })).toBe("92 BPM")
    expect(tempoText({ tempo: null, meter: "3/4" })).toBe("3/4")
    expect(tempoText({ tempo: null, meter: null })).toBe("")
  })
  it("keeps the tempo when an older page saves without it, and refuses nonsense", () => {
    const song = {
      version: 1, title: "x", artist: "", recordingUrl: null, durationSec: null, recordingTone: null, chartUrl: null,
      tone: null, toneChange: null, notes: "", parts: [],
    }
    expect(updateSongSchema.parse(song)).not.toHaveProperty("tempo")
    expect(updateSongSchema.parse({ ...song, tempo: null }).tempo).toBeNull()
    for (const tempo of [0, 29, 261, 92.5, "92"]) expect(updateSongSchema.safeParse({ ...song, tempo }).success).toBe(false)
    expect(updateSongSchema.safeParse({ ...song, meter: "7/16" }).success).toBe(false)
  })
})

describe("what a show still needs", () => {
  const NOW = at("2026-12-01", "17:00")
  const song = (id: string, more: Partial<Parameters<typeof showNeeds>[0]["songs"][number]> = {}) => ({
    id,
    recordingUrl: "https://youtu.be/x",
    tone: "C",
    parts: [{ id: `${id}-p`, name: "Vocals", memberIds: ["an"] }],
    ...more,
  })
  /** `ms`: until it ends. */
  const ofSongs = (ms: number, songIds: string[]) => ({ endsAt: new Date(NOW + ms), fullCast: false, songIds })
  const show = (more: Partial<Parameters<typeof showNeeds>[0]> = {}) =>
    showNeeds({
      lineup: lineup(),
      songs: [song("d"), song("c"), song("b"), song("a"), song("idea", { parts: [], tone: null })],
      members: [
        { memberId: "zoe", name: "Zoe" },
        { memberId: "dan", name: "Đan" },
        { memberId: "an", name: "An" },
      ],
      rehearsals: [ofSongs(1, ["a", "b", "c", "d"])],
      withFreeTime: new Set(["an"]),
      now: NOW,
      ...more,
    })
  const ids = (songs: { id: string }[]) => songs.map((s) => s.id)

  it("is empty when everything is there; ideas never count", () => {
    expect(show()).toEqual({ needPeople: [], incomplete: [], notRehearsed: [], noFreeTime: [] })
  })
  it("counts a song without parts, and one with an empty part, in running order", () => {
    const empty = { id: "p", name: "Bass", memberIds: [] }
    const songs = [song("d", { parts: [] }), song("b", { parts: [...song("b").parts, empty] }), song("a")]
    expect(ids(show({ songs }).needPeople)).toEqual(["b", "d"])
  })
  it("counts a song without a key or without a recording once", () => {
    const songs = [song("a", { tone: "" }), song("b", { recordingUrl: null, tone: null }), song("c")]
    expect(ids(show({ songs }).incomplete)).toEqual(["a", "b"])
  })
  it("counts a rehearsal until it is over, with dates as text too", () => {
    const rehearsals = [ofSongs(0, ["a", "b"]), ofSongs(1, ["b"])].map((r) => ({ ...r, endsAt: r.endsAt.toISOString() }))
    expect(ids(show({ rehearsals }).notRehearsed)).toEqual(["a", "c", "d"])
  })
  it("counts a rehearsal of the whole show for every song, also until it is over", () => {
    const ofAll = (ms: number) => ({ ...ofSongs(ms, []), fullCast: true })
    expect(ids(show({ rehearsals: [ofAll(1)] }).notRehearsed)).toEqual([])
    expect(ids(show({ rehearsals: [ofSongs(1, ["a"]), ofAll(0)] }).notRehearsed)).toEqual(["b", "c", "d"])
  })
  it("names people on a song who marked no free time, by name, and nobody while that is not known", () => {
    const parts = [{ id: "p", name: "Vocals", memberIds: ["zoe", "an", "dan", "left the show"] }]
    const songs = [song("a", { parts }), song("idea")]
    expect(show({ songs }).noFreeTime.map((p) => p.name)).toEqual(["Đan", "Zoe"])
    expect(show({ songs, withFreeTime: null }).noFreeTime).toEqual([])
  })
})

describe("choosing the time of a rehearsal together", () => {
  // A Thursday.
  const NOW = at("2026-12-24", "10:00")
  const evening = (ymd: string) => at(ymd, "19:00")
  const iso = (ms: number) => new Date(ms).toISOString()

  it("suits everybody when each of them comes, on time or late", () => {
    const said = (memberId: string, reply: "yes" | "late" | "no") => ({ memberId, reply })
    expect(nobodyMissing(["m1", "m2"], [said("m1", "yes"), said("m2", "late")])).toBe(true)
    expect(nobodyMissing(["m1", "m2"], [said("m1", "yes"), said("m2", "no")])).toBe(false)
    expect(nobodyMissing(["m1", "m2"], [said("m1", "yes"), said("m3", "yes")])).toBe(false)
    expect(nobodyMissing(["m1"], [said("m1", "yes"), said("m3", "no")])).toBe(true)
    expect(nobodyMissing([], [])).toBe(false)
    expect(nobodyMissing([], [said("m3", "yes")])).toBe(false)
  })

  it("ends on the day it begins, 24:00 included, in club time", () => {
    expect(endsSameDay(at("2026-12-28", "22:00"), 120, TZ)).toBe(true)
    expect(endsSameDay(at("2026-12-28", "22:01"), 120, TZ)).toBe(false)
    // 07:00 there, midnight in London.
    expect(endsSameDay(at("2026-12-28", "06:00"), 120, TZ)).toBe(true)
    expect(endsSameDay(at("2026-12-28", "06:00"), 120, "Europe/London")).toBe(false)
  })

  it("asks for an answer within two days, earlier when the times are nearer", () => {
    const by = (...days: string[]) => answerDay(days.map(evening), NOW, TZ)
    expect(by("2026-12-29", "2026-12-31")).toBe("2026-12-26")
    expect(by("2026-12-27")).toBe("2026-12-26")
    // One time tomorrow does not ruin it for the later ones, whatever the order.
    expect(by("2026-12-29", "2026-12-25")).toBe("2026-12-26")
    expect(by("2026-12-26")).toBe("2026-12-25")
    expect(by("2026-12-25", "2026-12-26")).toBe("2026-12-25")
    expect(by("2026-12-25")).toBe("2026-12-24")
    expect(by("2026-12-24")).toBe("2026-12-24")
    expect(by("2026-12-24", "2026-12-25")).toBe("2026-12-24")
  })

  it("counts only times that are ahead for the day to answer", () => {
    expect(answerDay([], NOW, TZ)).toBe("")
    expect(answerDay([NOW, NOW - HOUR], NOW, TZ)).toBe("")
    expect(answerDay([NOW - HOUR, evening("2026-12-26")], NOW, TZ)).toBe("2026-12-25")
  })

  it("counts the days in club time", () => {
    const times = [evening("2026-12-31")]
    expect(answerDay(times, at("2026-12-24", "23:59"), TZ)).toBe("2026-12-26")
    expect(answerDay(times, at("2026-12-25", "00:00"), TZ)).toBe("2026-12-27")
    // Still the 24th in London.
    expect(answerDay(times, at("2026-12-25", "00:00"), "Europe/London")).toBe("2026-12-26")
  })

  describe("tells whoever runs it to set a time", () => {
    const poll = (more: Partial<Parameters<typeof whyDue>[0]> = {}) => ({
      times: [{ startsAt: iso(evening("2026-12-29")), nobodyMissing: false }],
      called: 5,
      waiting: 2,
      answerBy: "2026-12-26",
      ...more,
    })
    const time = (ymd: string, nobodyMissing = false) => ({ startsAt: iso(evening(ymd)), nobodyMissing })

    it("not while people still have time to answer", () => {
      expect(whyDue(poll(), NOW, TZ)).toBeNull()
      // The answer day itself still counts.
      expect(whyDue(poll(), at("2026-12-26", "23:59"), TZ)).toBeNull()
    })

    it("as soon as one time suits everybody", () => {
      expect(whyDue(poll({ times: [time("2026-12-28"), time("2026-12-29", true)] }), NOW, TZ)).toBe("nobody-missing")
    })

    it("once everybody has answered, but not because nobody is needed", () => {
      expect(whyDue(poll({ waiting: 0 }), NOW, TZ)).toBe("all-answered")
      expect(whyDue(poll({ called: 0, waiting: 0 }), NOW, TZ)).toBeNull()
    })

    it("when the day to answer is over", () => {
      expect(whyDue(poll(), at("2026-12-27", "00:00"), TZ)).toBe("day-over")
    })

    it("on the day to answer when the first time is tomorrow or today", () => {
      const near = poll({ times: [time("2026-12-26")], answerBy: "2026-12-25" })
      expect(whyDue(near, NOW, TZ)).toBeNull()
      expect(whyDue(near, at("2026-12-25", "00:00"), TZ)).toBe("first-is-near")
      const now = poll({ times: [time("2026-12-24")], answerBy: "2026-12-24" })
      expect(whyDue(now, NOW, TZ)).toBe("first-is-near")
    })

    it("with the first reason that holds", () => {
      const all = poll({ times: [time("2026-12-28", true)], waiting: 0 })
      const late = at("2026-12-27", "09:00")
      expect(whyDue(all, late, TZ)).toBe("nobody-missing")
      expect(whyDue({ ...all, times: [time("2026-12-28")] }, late, TZ)).toBe("all-answered")
      expect(whyDue({ ...all, times: [time("2026-12-28")], waiting: 1 }, late, TZ)).toBe("day-over")
    })

    it("not for times that have begun", () => {
      const later = at("2026-12-28", "20:00")
      expect(whyDue(poll({ times: [time("2026-12-28", true)] }), later, TZ)).toBeNull()
      expect(
        whyDue(poll({ times: [time("2026-12-28", true), time("2026-12-31")], answerBy: "2026-12-29" }), later, TZ),
      ).toBeNull()
    })
  })

  it("counts its songs as planned for as long as one of the times is possible", () => {
    const song = { id: "a", recordingUrl: "https://youtu.be/x", tone: "Em", parts: [{ id: "p", name: "Bass", memberIds: ["m1"] }] }
    const show = (now: number) =>
      showNeeds({
        lineup: [{ id: "s", name: "Demo", songIds: ["a"] }],
        songs: [song],
        members: [],
        rehearsals: [{ endsAt: iso(at("2026-12-29", "21:00")), fullCast: false, songIds: ["a"] }],
        withFreeTime: null,
        now,
      }).notRehearsed
    expect(show(NOW)).toEqual([])
    expect(show(at("2026-12-29", "21:00"))).toEqual([song])
  })

  describe("requests", () => {
    const ids = Array.from({ length: 11 }, (_, i) => `0197a1b2-0000-7000-8000-0000000000${String(i + 10)}`)
    const times = ids.map((_, i) => iso(NOW + (i + 1) * 24 * HOUR))
    const start = { minutes: 120, songIds: [ids[0]], times: times.slice(0, 3) }
    const reasons = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
      result.error?.issues.map(({ message }) => message)

    it("begins with one to six different times, and may leave the place open", () => {
      expect(startPollSchema.parse({ ...start, times: times.slice(0, 1) })).toEqual({
        ...start,
        times: times.slice(0, 1),
        location: "",
        note: "",
        fullCast: false,
      })
      expect(startPollSchema.safeParse({ ...start, times: times.slice(0, LIMITS.timesPerPoll) }).success).toBe(true)
      expect(reasons(startPollSchema.safeParse({ ...start, times: [] }))).toEqual([why("poll/none")])
      expect(reasons(startPollSchema.safeParse({ ...start, times: times.slice(0, LIMITS.timesPerPoll + 1) }))).toEqual([
        why("poll/max-times", { max: LIMITS.timesPerPoll }),
      ])
      // The same moment, written in another zone.
      const same = ["2026-12-29T12:00:00.000Z", "2026-12-29T19:00:00.000+07:00"]
      expect(reasons(startPollSchema.safeParse({ ...start, times: same }))).toEqual([why("poll/twice")])
    })

    it("needs songs or everybody, and a length that a rehearsal can have", () => {
      expect(reasons(startPollSchema.safeParse({ ...start, songIds: [] }))).toEqual([why("song/none")])
      expect(startPollSchema.safeParse({ ...start, songIds: [], fullCast: true }).success).toBe(true)
      const lasting = (minutes: number) => startPollSchema.safeParse({ ...start, minutes })
      expect(lasting(15).success).toBe(true)
      expect(lasting(14).success).toBe(false)
      expect(lasting(90.5).success).toBe(false)
      expect(lasting(LIMITS.rehearsalMaxHours * 60).success).toBe(true)
      expect(reasons(lasting(LIMITS.rehearsalMaxHours * 60 + 1))).toEqual([
        why("rehearsal/too-long", { max: LIMITS.rehearsalMaxHours }),
      ])
    })

    it("changes only the times that it names", () => {
      expect(chooseAgainSchema.parse({ version: 3 })).toEqual({ addTimes: [], removeTimeIds: [], version: 3 })
      expect(chooseAgainSchema.safeParse({ addTimes: times.slice(0, 1) }).success).toBe(false)
      const { times: _times, ...fields } = start
      expect(updatePollSchema.parse({ ...fields, version: 1, removeTimeIds: [ids[1]] })).toMatchObject({
        addTimes: [],
        removeTimeIds: [ids[1]],
      })
      expect(reasons(updatePollSchema.safeParse({ ...fields, songIds: [], version: 1 }))).toEqual([why("song/none")])
    })

    it("answers one to ten times, each once", () => {
      const answers = (n: number) => ({ answers: ids.slice(0, n).map((timeId) => ({ timeId, reply: "yes" })) })
      expect(answerPollSchema.safeParse(answers(0)).success).toBe(false)
      expect(answerPollSchema.safeParse(answers(10)).success).toBe(true)
      expect(answerPollSchema.safeParse(answers(11)).success).toBe(false)
      expect(answerPollSchema.safeParse({ answers: [{ timeId: ids[0], reply: null }] }).success).toBe(true)
      const [first] = answers(1).answers
      expect(answerPollSchema.safeParse({ answers: [first, { ...first, reply: "no" }] }).success).toBe(false)
    })

    it("sets a time with or without a place", () => {
      const set = { timeId: ids[0], version: 1 }
      expect(setTimeSchema.parse(set)).toEqual(set)
      expect(setTimeSchema.parse({ ...set, location: "  Phòng   CLB " }).location).toBe("Phòng CLB")
      expect(reasons(setTimeSchema.safeParse({ ...set, location: " " }))).toEqual([
        why("field/missing", { field: "location" }),
      ])
    })
  })
})

describe("what to bring to a show", () => {
  const song = (...names: string[]) => ({ parts: names.map((name) => ({ name })) })

  it("has every part of the songs once, in the club's order and spelling, then the others from A to Z", () => {
    const songs = [song("trống", "Sáo", "HÁT CHÍNH"), song("Đàn tranh", "Trong", " Bass ")]
    expect(distinctParts(songs, ["Hát chính", "Bass", "Trống", "Cajon"])).toEqual([
      "Hát chính",
      "Bass",
      "Trống",
      "Đàn tranh",
      "Sáo",
    ])
    expect(distinctParts([song("🎸", "")], ["Bass"])).toEqual([])
  })

  it("asks for an instrument wherever one is played, also by somebody who sings", () => {
    const voices = ["Hát chính", "Hát bè", "Rap", "Vocals", "Backing vocals"]
    for (const name of [
      ...[...DEFAULT_PARTS.vi, ...DEFAULT_PARTS.en].filter((part) => !voices.includes(part)),
      "Guitar đệm hát",
      "Piano đệm hát",
      "Đệm hát",
      "Hi-hat",
      "Guitar/hát",
      "Guitar & Vocal",
      "Harmonica",
      "Đàn tranh",
      "Đàn hát",
      "Đàn hát".normalize("NFD"),
      "Kèn",
      "Loop station",
    ])
      expect(needsInstrument(name), name).toBe(true)
  })

  it("asks for nothing where people sing, speak or dance", () => {
    for (const name of [
      "Hát chính",
      "Hát bè",
      "Rap",
      "Vocals",
      "Backing vocals",
      "Giọng nữ",
      "Beatbox",
      "MC",
      "Hợp xướng",
      "Dàn hợp xướng",
      "Hòa âm",
      "Choir",
      "Harmony",
      "Chorus",
      "Múa",
      "Dance",
      "Nhảy",
    ])
      expect(needsInstrument(name), name).toBe(false)
  })

  it("tells two things apart by their accents, and not by how they were typed", () => {
    expect(gearKey("Dây đàn")).not.toBe(gearKey("Dây dẫn"))
    expect(gearKey("  Dây   ĐÀN ")).toBe("dây đàn")
    expect(gearKey("Ổ cắm".normalize("NFD"))).toBe(gearKey("Ổ cắm".normalize("NFC")))
  })

  it("is open until somebody brings it who has not said no", () => {
    const thing = { atVenue: false, isHere: false, bringers: [] }
    const by = (...answers: ("yes" | "no" | null)[]) => ({ ...thing, bringers: answers.map((answer) => ({ answer })) })
    expect(gearIsOpen(thing)).toBe(true)
    expect(gearIsOpen(by(null))).toBe(false)
    expect(gearIsOpen(by("yes"))).toBe(false)
    expect(gearIsOpen(by("yes", "no"))).toBe(true)
    expect(gearIsOpen({ ...by("no"), isHere: true })).toBe(false)
    expect(gearIsOpen({ ...thing, atVenue: true })).toBe(false)
  })

  it("has to be there on the day of the bring-by time, else on that of the show, in club time", () => {
    const eventAt = "2027-01-14T12:30:00.000Z"
    expect(bringDay({ bringBy: null, eventAt }, TZ)).toBe("2027-01-14")
    // 01:00 on the 13th in Vietnam.
    expect(bringDay({ bringBy: "2027-01-12T18:00:00.000Z", eventAt }, TZ)).toBe("2027-01-13")
    expect(bringDay({ bringBy: null, eventAt: new Date(eventAt) }, "UTC")).toBe("2027-01-14")
  })
})
