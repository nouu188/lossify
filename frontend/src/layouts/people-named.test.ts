import { expect, it } from "vitest"

import type { SpaceSummaryDto } from "@/contracts/api"
import { peopleNamed } from "@/layouts/people-named"

const SHOW = [{ id: "s" } as SpaceSummaryDto]
const person = (name: string, shows: SpaceSummaryDto[] = []) => ({
  name,
  shows,
})
const find = (search: string, ...people: ReturnType<typeof person>[]) =>
  peopleNamed(search, people).map((p) => p.name)

it("puts a whole name first, then the people of the reader's shows", () => {
  expect(
    find(
      "huong",
      person("Bùi Ngọc Hương"),
      person("Hương Giang", SHOW),
      person("Hướng", SHOW),
      person("Lê Hương"),
      person("Vy", SHOW)
    )
  ).toEqual(["Hướng", "Hương Giang", "Bùi Ngọc Hương", "Lê Hương"])
})

it("takes a name that starts with it before one that only has it inside", () => {
  expect(find("an", person("Lan", SHOW), person("Minh An"))).toEqual([
    "Minh An",
    "Lan",
  ])
})
