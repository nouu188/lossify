import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { ToneShift } from "@/components/shared/tone-shift"

/** What people see and what a screen reader says. */
function read(from: string | null, to: string | null) {
  const { container } = render(<ToneShift from={from} to={to} />)
  const spoken = [...container.querySelectorAll(".sr-only")].map(
    (el) => el.textContent
  )
  container.querySelectorAll(".sr-only").forEach((el) => el.remove())
  return { seen: container.textContent, spoken: spoken.join(" ") }
}

describe("ToneShift", () => {
  it("shows one key when there is no change", () => {
    expect(read("G", null)).toEqual({ seen: "G", spoken: "G" })
    expect(read("G", "G")).toEqual({ seen: "G", spoken: "G" })
    expect(read(null, "D")).toEqual({ seen: "D", spoken: "D" })
  })

  it("shows and says both keys when it changes", () => {
    expect(read("Em", "Gm")).toEqual({
      seen: "EmGm",
      spoken: "E minor changes to G minor",
    })
  })

  it("draws the flat and says it", () => {
    expect(read("Bbm", null)).toEqual({ seen: "Bm", spoken: "B flat minor" })
  })

  it("says when nobody has set a key", () => {
    expect(read(null, null).seen).toBe("No key")
  })
})
