import { describe, expect, it } from "vitest"

import { answerBlocks } from "@/features/ai/answer-blocks"

describe("answerBlocks", () => {
  it("separates paragraphs and lists", () => {
    expect(answerBlocks("Two songs:\n- Có Em\n- Lạ Lùng\n\nSee you.")).toEqual([
      { kind: "text", lines: ["Two songs:"] },
      { kind: "list", lines: ["Có Em", "Lạ Lùng"] },
      { kind: "text", lines: ["See you."] },
    ])
  })

  it("keeps markup as harmless text", () => {
    expect(answerBlocks("**Bold** <img src=x> [link](https://x.y)")).toEqual([
      { kind: "text", lines: ["Bold <img src=x> [link](https://x.y)"] },
    ])
  })

  it("waits with a bullet until its first words arrive", () => {
    expect(answerBlocks("- Có Em\n-")).toEqual([
      { kind: "list", lines: ["Có Em"] },
    ])
  })

  it("has nothing to show for an empty answer", () => {
    expect(answerBlocks("\n \n")).toEqual([])
  })
})
