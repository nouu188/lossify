import { describe, expect, it } from "vitest"

import { mergePeople } from "@/lib/merge-people"

describe("mergePeople", () => {
  it("keeps the list as it is now when nothing was ticked", () => {
    expect(mergePeople(["an"], ["an"], ["an", "ngoc"])).toEqual(["an", "ngoc"])
    expect(mergePeople(["an"], ["an"], [])).toEqual([])
  })

  it("adds and removes only what this person changed", () => {
    expect(mergePeople(["an"], ["an", "ly"], ["an", "ngoc"])).toEqual([
      "an",
      "ngoc",
      "ly",
    ])
    expect(mergePeople(["an"], [], ["an", "ngoc"])).toEqual(["ngoc"])
  })

  it("lists nobody twice when both added the same person", () => {
    expect(mergePeople([], ["ly"], ["ly"])).toEqual(["ly"])
  })

  it("puts people back where they were when nobody else changed the list", () => {
    expect(mergePeople(["ly"], ["an", "ly"], ["ly"])).toEqual(["an", "ly"])
  })
})
