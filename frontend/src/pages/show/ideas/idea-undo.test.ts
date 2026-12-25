import { describe, expect, it } from "vitest"

import { returnedToIdeasMessage } from "@/pages/show/ideas/idea-undo"
import { en } from "@/test/setup-texts"

const t = { ...en.core, ...en.show }

describe("returnedToIdeasMessage", () => {
  it("says nothing about rehearsals when the song was in none", () => {
    expect(returnedToIdeasMessage(t, "Hát", 0)).toBe("Moved “Hát” to Ideas")
  })

  it("says how many rehearsals the song was taken out of", () => {
    expect(returnedToIdeasMessage(t, "Hát", 1)).toBe(
      "Moved “Hát” to Ideas and removed it from 1 rehearsal."
    )
    expect(returnedToIdeasMessage(t, "Hát", 3)).toBe(
      "Moved “Hát” to Ideas and removed it from 3 rehearsals."
    )
  })
})
