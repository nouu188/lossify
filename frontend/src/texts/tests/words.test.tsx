import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import type { Day } from "@/texts/day"
import * as en from "@/texts/en/words"
import * as vi from "@/texts/vi/words"

afterEach(cleanup)

/** Some spaces do not break. */
const plain = (text: string) => text.replaceAll("\u00a0", " ")
const friday: Day = { weekday: 5, day: 25, month: 12, year: 2026 }
const sunday: Day = { weekday: 0, day: 27, month: 12, year: 2026 }

describe("Vietnamese grammar", () => {
  it("writes a day with a small letter inside a sentence, and Sunday always in one way", () => {
    expect([vi.day(friday), vi.dayInside(friday)].map(plain)).toEqual([
      "Thứ Sáu 25/12",
      "thứ Sáu 25/12",
    ])
    expect([vi.day(sunday), vi.dayInside(sunday)].map(plain)).toEqual([
      "Chủ nhật 27/12",
      "Chủ nhật 27/12",
    ])
    expect([vi.dayShort(friday), vi.dayShort(sunday)].map(plain)).toEqual([
      "T6 25/12",
      "CN 27/12",
    ])
    expect([vi.countdown(1), vi.countdownInside(1)]).toEqual([
      "Ngày mai",
      "ngày mai",
    ])
  })

  it("has one form for every number, and lists without a comma before the last one", () => {
    expect([1, 12, 1204].map((n) => plain(vi.count(n, "bài")))).toEqual([
      "1 bài",
      "12 bài",
      "1.204 bài",
    ])
    expect(vi.all(["An"])).toBe("An")
    expect(vi.all(["An", "Bình", "Chi"])).toBe("An, Bình và Chi")
    expect(vi.either(["An", "Bình"])).toBe("An hoặc Bình")
    expect(plain(vi.first(["An", "Bình", "Chi", "Dũng"], 3))).toBe(
      "An, Bình và 2 người khác"
    )
  })

  it("reads out a part of a whole in words, because 3/10 sounds like a day", () => {
    render(<p>{vi.of(3, 10, "bài")}</p>)
    expect(screen.getByText("3/10 bài")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByText("3 trong 10 bài")).toHaveClass("sr-only")
  })
})

describe("English grammar", () => {
  it("has two forms for a number, and lists without a comma before the last one", () => {
    expect([
      en.count(1, "song"),
      en.count(0, "song"),
      en.count(2, "person", "people"),
    ]).toEqual(["1 song", "0 songs", "2 people"])
    expect(en.all(["An", "Bình", "Chi"])).toBe("An, Bình and Chi")
    expect(en.first(["An", "Bình", "Chi", "Dũng"], 3)).toBe(
      "An, Bình and 2 more"
    )
    expect(en.day(friday)).toBe("Fri 25 Dec")
    expect([45, 60, 120, 870].map((n) => plain(en.minutes(n)))).toEqual([
      "45 min",
      "1 h",
      "2 h",
      "14 h 30 min",
    ])
  })
})
