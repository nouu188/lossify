import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { CoverPicker } from "@/components/shared/cover-picker"
import type { Cover } from "@/contracts/api"
import { INKS, MOTIFS } from "@/contracts/constants"

function Harness() {
  const [cover, setCover] = useState<Cover>({ ink: "jade", motif: "moon" })
  return (
    <>
      <CoverPicker
        value={cover}
        onChange={setCover}
        title="Trăng"
        idPrefix="test"
      />
      <output>{`${cover.ink} ${cover.motif}`}</output>
    </>
  )
}
afterEach(cleanup)

const chosen = () => screen.getByRole("status").textContent

describe("CoverPicker", () => {
  it("offers every ink and motif by name, in two labelled groups", () => {
    render(<Harness />)
    expect(
      screen.getByRole("radiogroup", { name: "Colour" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("radiogroup", { name: "Drawing" })
    ).toBeInTheDocument()
    expect(screen.getAllByRole("radio")).toHaveLength(
      INKS.length + MOTIFS.length
    )
    expect(screen.getByRole("radio", { name: "Jade green" })).toBeChecked()
    expect(screen.getByRole("radio", { name: "Moon over water" })).toBeChecked()
  })

  it("changes one part of the cover at a time", () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole("radio", { name: "Plum purple" }))
    expect(chosen()).toBe("plum moon")
    fireEvent.click(screen.getByRole("radio", { name: "Lotus" }))
    expect(chosen()).toBe("plum lotus")
  })

  it("surprises with another ink and another drawing", () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole("button", { name: "Random cover" }))
    expect(chosen()).not.toMatch(/jade|moon/)
  })
})
