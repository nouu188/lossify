import { describe, expect, it } from "vitest"

import { parseEmails } from "@/pages/club/people/parse-emails"

describe("parseEmails", () => {
  it("splits on commas, spaces and line breaks", () => {
    const result = parseEmails("a@x.com, b@x.com;c@x.com\nd@x.com   e@x.com")
    expect(result.valid).toEqual([
      "a@x.com",
      "b@x.com",
      "c@x.com",
      "d@x.com",
      "e@x.com",
    ])
    expect(result.invalid).toEqual([])
  })

  it("lowercases and dedupes", () => {
    const result = parseEmails("Minh@Lossify.local, minh@lossify.local")
    expect(result.valid).toEqual(["minh@lossify.local"])
  })

  it("flags invalid addresses without dropping valid ones", () => {
    const result = parseEmails(
      "good@x.com, not-an-email, another@@x, also@x.org"
    )
    expect(result.valid).toEqual(["good@x.com", "also@x.org"])
    expect(result.invalid).toEqual(["not-an-email", "another@@x"])
  })

  it("returns nothing for blank input", () => {
    expect(parseEmails("  \n , ")).toEqual({ valid: [], invalid: [] })
  })
})
