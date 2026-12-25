import { matchRoutes } from "react-router-dom"
import { expect, it } from "vitest"

import { router } from "@/app/router"
import { OverPages } from "@/layouts/over-pages"

it.each([
  ["/app/shows/s/lineup", "lineup"],
  ["/app/shows/s/lineup/gear", "lineup/gear"],
  // Old links to a song.
  ["/app/shows/s/lineup/a1", "shows/:spaceId/lineup/:songId"],
])("opens %s as %s", (address, path) => {
  expect(matchRoutes(router.routes, address)?.at(-1)?.route.path).toBe(path)
})

it.each([
  ["pictures/camera", true],
  ["pictures/sort", true],
  // It has a connection of its own and asks for nothing of the pages behind it.
  ["stage", false],
])("keeps the pages behind /%s: %s", (page, isKept) => {
  const above = matchRoutes(router.routes, `/app/shows/s/${page}`) ?? []
  expect(above.length).toBeGreaterThan(1)
  expect(
    above.some(
      ({ route }) =>
        (route.element as { type?: unknown } | undefined)?.type === OverPages
    )
  ).toBe(isKept)
})
