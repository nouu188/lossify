import { describe, expect, it } from "vitest"

import { fitKey, fitType } from "@/pages/show/stage/fit-type"

/** What the browser computes for a box of the given size. */
function size(css: string, w: number, h: number): number {
  const value = css
    .replaceAll("var(--w)", String(w))
    .replaceAll(/var\(--[hk]\)/g, String(h))
    .replaceAll(/\b(min|max)\(/g, "Math.$1(")
  return new Function(`return ${value}`)() as number
}

const title = { maxLines: 4, lineHeight: 1.12 }

describe("fitType", () => {
  it("gives one short word the width of the box", () => {
    expect(size(fitType("Yêu", title), 350, 1000)).toBeCloseTo(350 / 1.66, 0)
  })

  it("breaks a long title into lines when the box is tall, and keeps one line when it is flat", () => {
    const css = fitType("Tháng Tư Là Lời Nói Dối Của Em", title)
    const tall = size(css, 350, 300)
    const flat = size(css, 1400, 80)
    expect(tall).toBeGreaterThan(60)
    expect(tall * 1.12 * 3).toBeLessThanOrEqual(300)
    expect(flat).toBeCloseTo(80 / 1.12, 0)
  })

  it("never lets the longest word be wider than the box", () => {
    expect(
      size(fitType("Nghiêng nghiêng", title), 300, 5000) * 0.58 * 6
    ).toBeLessThanOrEqual(300)
  })
})

describe("fitKey", () => {
  it("fills the height with one key and shrinks for a change", () => {
    expect(size(fitKey("G", null), 350, 160)).toBe(160)
    expect(size(fitKey("C#m", "D#m"), 350, 160)).toBeCloseTo(350 / 5.74, 0)
  })
})
