import { describe, expect, it } from "vitest"

import { formatLength, parseLength } from "@/lib/duration"

describe("durations", () => {
  it("writes song lengths as minutes and seconds", () => {
    expect(formatLength(245)).toBe("4:05")
    expect(formatLength(59.9)).toBe("0:59")
    expect(formatLength(-1)).toBe("0:00")
  })

  it("reads song lengths back", () => {
    expect(parseLength(" 4:05 ")).toBe(245)
    expect(parseLength("")).toBeNull()
    for (const text of ["4:5", "4:75", "245", "four"])
      expect(parseLength(text)).toBeNaN()
  })
})
