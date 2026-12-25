import { describe, expect, it } from "vitest"

import {
  capoFor,
  keyName,
  parseKey,
  semitonesBetween,
  transposeKey,
} from "@/lib/music-key"

describe("parseKey", () => {
  it("reads the ways people write keys", () => {
    expect(parseKey("C")).toEqual({ pitch: 0, minor: false })
    expect(parseKey(" bbm ")).toEqual({ pitch: 10, minor: true })
    expect(parseKey("F♯ minor")).toEqual({ pitch: 6, minor: true })
    expect(parseKey("Cb")).toEqual({ pitch: 11, minor: false })
  })

  it("does not guess at anything else", () => {
    for (const text of ["Capo 2", "H", "", null, "C7", "Cm7"])
      expect(parseKey(text)).toBeNull()
  })
})

describe("semitonesBetween", () => {
  it("takes the shorter way round", () => {
    expect(semitonesBetween("C", "A")).toBe(-3)
    expect(semitonesBetween("A", "C")).toBe(3)
    expect(semitonesBetween("B", "C")).toBe(1)
    expect(semitonesBetween("C", "F#")).toBe(6)
  })

  it("treats relative keys as the same notes", () => {
    expect(semitonesBetween("Em", "G")).toBe(0)
    expect(semitonesBetween("Am", "D")).toBe(2)
  })

  it("knows when it cannot tell", () => {
    expect(semitonesBetween("C", "Capo 2")).toBeNull()
  })
})

describe("transposeKey", () => {
  it("wraps around and keeps the usual spelling", () => {
    expect(keyName(transposeKey({ pitch: 11, minor: false }, 2))).toBe("Db")
    expect(keyName(transposeKey({ pitch: 0, minor: true }, -1))).toBe("Bm")
  })
})

describe("capoFor", () => {
  it("finds the lowest fret with open chords", () => {
    expect(capoFor("Eb")).toEqual({ fret: 1, shape: "D" })
    expect(capoFor("Bbm")).toEqual({ fret: 1, shape: "Am" })
    expect(capoFor("F#m")).toEqual({ fret: 2, shape: "Em" })
  })

  it("is quiet when no capo is needed", () => {
    expect(capoFor("G")).toBeNull()
    expect(capoFor("Capo 2")).toBeNull()
  })
})
