import { describe, expect, it } from "vitest"

import type { SongDto } from "@/contracts/api"
import { likesOf, sortIdeas } from "@/pages/show/ideas/idea-order"

const idea = (id: string, createdAt: string) => ({ id, createdAt }) as SongDto
const ideas = [
  idea("old", "2026-12-01T00:00:00.000Z"),
  idea("new", "2026-12-20T00:00:00.000Z"),
  idea("mid", "2026-12-10T00:00:00.000Z"),
]
const ids = (list: SongDto[]) => list.map((s) => s.id)

describe("likesOf", () => {
  it("counts likes only, not other things people said about the song", () => {
    const take = { memberId: "m", readiness: null, tone: null }
    expect(
      likesOf({
        takes: [
          { ...take, liked: true },
          { ...take, liked: false, tone: "Dm" },
        ],
      })
    ).toBe(1)
  })
})

describe("sortIdeas", () => {
  it("puts the newest first", () => {
    expect(ids(sortIdeas(ideas, "newest", { old: 9 }))).toEqual([
      "new",
      "mid",
      "old",
    ])
  })

  it("puts the most liked first, the newest first among equals", () => {
    expect(ids(sortIdeas(ideas, "liked", { old: 2 }))).toEqual([
      "old",
      "new",
      "mid",
    ])
  })
})
