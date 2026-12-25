import { describe, expect, it } from "vitest"

import { why } from "@/contracts/problems"

import type {
  RehearsalDto,
  RehearsalWarning,
  SongDto,
  SpaceMemberDto,
} from "@/contracts/api"
import {
  addMinutesToHm,
  callTimes,
  changesInWords,
  emptyValues,
  valuesForAnother,
  myChanges,
  serverFormErrors,
  songTimes,
  startWithin,
  valuesFromRehearsal,
  warningText,
  type RehearsalFormValues,
} from "@/pages/show/rehearsals/rehearsal-model"
import { validateRehearsal } from "@/pages/show/rehearsals/planner/checks"
import { en } from "@/test/setup-texts"

const t = { ...en.core, ...en.show }
const TZ = "Asia/Ho_Chi_Minh"
const SONG = "0196a000-0000-7000-8000-000000000001"

const base: RehearsalFormValues = {
  songIds: [SONG],
  fullCast: false,
  durationMinutes: 120,
  date: "2026-12-03",
  start: "19:00",
  end: "21:00",
  location: " Phòng CLB ",
  note: "",
  together: false,
  times: [],
  without: [],
}

describe("validateRehearsal", () => {
  it("converts club-zone wall clock to instants and trims the location", () => {
    const result = validateRehearsal(base, TZ)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.input.startsAt).toBe("2026-12-03T12:00:00.000Z")
    expect(result.input.endsAt).toBe("2026-12-03T14:00:00.000Z")
    expect(result.input.location).toBe("Phòng CLB")
  })

  it("rejects an end before the start on the form field", () => {
    const result = validateRehearsal({ ...base, end: "18:30" }, TZ)
    expect(result).toEqual({
      ok: false,
      errors: { end: why("time/end-first") },
    })
  })

  it("rejects longer than twelve hours on the end field", () => {
    const result = validateRehearsal(
      { ...base, start: "06:00", end: "19:00" },
      TZ
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.end).toBe(why("rehearsal/too-long", { max: 12 }))
  })

  it("requires songs unless whole cast is on", () => {
    const none = validateRehearsal({ ...base, songIds: [] }, TZ)
    expect(none.ok).toBe(false)
    if (!none.ok) expect(none.errors.songIds).toBe(why("song/none"))
    expect(
      validateRehearsal({ ...base, songIds: [], fullCast: true }, TZ).ok
    ).toBe(true)
  })

  it("reports everything that is missing at once", () => {
    const result = validateRehearsal(emptyValues([]), TZ)
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(Object.keys(result.errors).sort()).toEqual([
        "date",
        "location",
        "songIds",
      ])
  })

  it("adds the version for updates", () => {
    const result = validateRehearsal(base, TZ, 3)
    expect(result.ok && "version" in result && result.version).toBe(3)
  })
})

describe("emptyValues", () => {
  it("starts without a place or a day, so nobody books today by accident", () => {
    const values = emptyValues(["s1"])
    expect(values).toMatchObject({ songIds: ["s1"], date: "", location: "" })
  })

  it("takes over a time that was chosen before", () => {
    const values = emptyValues([], { ymd: "2026-12-25", hm: "20:00" })
    expect(values).toMatchObject({
      date: "2026-12-25",
      start: "20:00",
      end: "22:00",
    })
  })
})

describe("valuesForAnother", () => {
  const first = {
    ...emptyValues(["s1"], { ymd: "2026-12-26", hm: "17:00" }),
    durationMinutes: 180,
    end: "20:00",
    location: "Studio B2",
    note: "Bring cables",
  }

  it("keeps songs, length and place, and leaves day, time and note open", () => {
    expect(valuesForAnother(first)).toEqual({
      ...first,
      date: "",
      start: "19:00",
      end: "22:00",
      note: "",
    })
  })

  it("begins as early as the first one when there is not enough left of an evening", () => {
    const long = {
      ...first,
      start: "08:00",
      end: "18:00",
      durationMinutes: 600,
    }
    expect(valuesForAnother(long)).toMatchObject({
      start: "08:00",
      end: "18:00",
    })
  })
})

describe("startWithin", () => {
  const at = (hm: string) => Date.parse(`2026-12-03T${hm}:00+07:00`)

  it("keeps the usual hour when the window allows it", () => {
    expect(
      startWithin({ start: at("08:00"), end: at("23:00") }, "19:00", 120, TZ)
    ).toBe(at("19:00"))
  })

  it("moves to the nearest start that still fits", () => {
    expect(
      startWithin({ start: at("08:00"), end: at("17:00") }, "19:00", 120, TZ)
    ).toBe(at("15:00"))
    expect(
      startWithin({ start: at("20:00"), end: at("23:00") }, "19:00", 120, TZ)
    ).toBe(at("20:00"))
  })
})

describe("callTimes", () => {
  it("rounds outwards to five minutes and stays inside the rehearsal", () => {
    const songs = ["a", "b", "c", "d", "e", "f", "g"]
    const songById = new Map(
      songs.map((id) => [
        id,
        { parts: [{ name: "Vocals", memberIds: [id] }] } as unknown as SongDto,
      ])
    )
    const start = Date.parse("2026-12-03T12:00:00Z")
    const end = Date.parse("2026-12-03T14:00:00Z")
    const times = callTimes(
      { start, end, fullCast: false, songIds: songs, calledMemberIds: songs },
      songById
    )
    const minutes = (id: string) =>
      [times.get(id)!.start, times.get(id)!.end].map(
        (t) => (t - start) / 60_000
      )
    // Seven songs in two hours: about 17 minutes each.
    expect(minutes("b")).toEqual([15, 35])
    expect(minutes("g")).toEqual([100, 120])
  })
})

describe("two people editing one rehearsal", () => {
  it("names what is different", () => {
    expect(
      changesInWords(t, base, { ...base, location: "C3", note: "Bring cables" })
    ).toBe("the place and the note")
    expect(changesInWords(t, base, { ...base, songIds: [SONG] })).toBe("")
  })

  it("keeps only my own changes, with the whole time as one of them", () => {
    expect(myChanges(base, { ...base, note: "Bring cables" })).toEqual({
      note: "Bring cables",
    })
    expect(
      myChanges(base, { ...base, end: "22:00", durationMinutes: 180 })
    ).toEqual({
      start: "19:00",
      end: "22:00",
      durationMinutes: 180,
    })
  })
})

describe("warnings in words", () => {
  const members = new Map([
    ["an", { name: "Minh An" } as SpaceMemberDto],
    ["lan", { name: "Lan" } as SpaceMemberDto],
  ])

  it("names the people and the other show", () => {
    const warning: RehearsalWarning = {
      type: "double-booked",
      memberIds: ["an", "lan"],
      spaceId: "s",
    }
    expect(
      warningText(t, warning, members, new Map([["s", "Acoustic Night"]]))
    ).toBe(
      "Lan and Minh An are also needed at the Acoustic Night rehearsal at this time."
    )
    expect(warningText(t, warning, members)).toContain("another rehearsal")
  })
})

describe("time helpers", () => {
  it("adds minutes to a clock time", () => {
    expect(addMinutesToHm("19:00", 90)).toBe("20:30")
    expect(addMinutesToHm("22:00", 120)).toBe("24:00")
    expect(addMinutesToHm("23:00", 120)).toBe("01:00")
  })

  it("books and edits a rehearsal that ends at midnight, but none that ends after it", () => {
    const late = { ...base, start: "22:00", end: addMinutesToHm("22:00", 120) }
    const booked = validateRehearsal(late, TZ)
    expect(booked.ok && booked.input.endsAt).toBe("2026-12-03T17:00:00.000Z")
    const saved = {
      startsAt: "2026-12-03T15:00:00.000Z",
      endsAt: "2026-12-03T17:00:00.000Z",
      songIds: [SONG],
    } as RehearsalDto
    expect(valuesFromRehearsal(saved, TZ)).toMatchObject({
      date: "2026-12-03",
      start: "22:00",
      end: "24:00",
    })
    expect(
      validateRehearsal({ ...late, end: addMinutesToHm("23:00", 120) }, TZ).ok
    ).toBe(false)
  })

  it("maps server paths to form fields", () => {
    const errors = serverFormErrors({
      status: 422,
      offline: false,
      problem: {
        type: "about:blank",
        title: "Invalid",
        status: 422,
        code: "validation/failed",
        errors: [
          { path: "body.startsAt", message: "Pick a start" },
          { path: "body.songIds.1", message: "This song isn't in the setlist" },
        ],
      },
    })
    expect(errors).toEqual({
      start: "Pick a start",
      songIds: "This song isn't in the setlist",
    })
  })
})

it("gives the songs equal time on whole five minutes, without a gap or an overlap", () => {
  const at = (hm: string) => Date.parse(`2026-12-03T${hm}:00Z`)
  const times = songTimes({ start: at("19:00"), end: at("20:10") }, 3)
  expect(times).toEqual([
    { start: at("19:00"), end: at("19:20") },
    { start: at("19:20"), end: at("19:45") },
    { start: at("19:45"), end: at("20:10") },
  ])
  expect(songTimes({ start: at("19:00"), end: at("20:00") }, 0)).toEqual([])
})
