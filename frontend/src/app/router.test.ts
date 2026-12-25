import { matchRoutes } from "react-router-dom"
import { expect, it } from "vitest"

import { router } from "@/app/router"

it.each([
  ["/app/shows/s/lineup", "lineup"],
  ["/app/shows/s/lineup/gear", "lineup/gear"],
  // Old links to a song.
  ["/app/shows/s/lineup/a1", "shows/:spaceId/lineup/:songId"],
])("opens %s as %s", (address, path) => {
  expect(matchRoutes(router.routes, address)?.at(-1)?.route.path).toBe(path)
})
