import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { songsApi } from "@/app/api/endpoints/songs"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"
import { json, stubApi } from "@/test/api"

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const known = () =>
  spacesApi.endpoints.getSpace.select("s")(store.getState()).data?.name
/** A page that shows the show. */
const open = () => store.dispatch(spacesApi.endpoints.getSpace.initiate("s"))
const someoneChanges = () =>
  store.dispatch(api.util.invalidateTags([{ type: "Space", id: "s" }]))

let answer: () => Response
let requests: Request[]
beforeEach(async () => {
  vi.useFakeTimers()
  answer = () => json({ id: "s", name: "Tình Ca" })
  requests = stubApi(() => answer())
  store.dispatch(api.util.resetApiState())
  const page = open()
  await page
  page.unsubscribe()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("keeps what has changed meanwhile, and asks once somebody opens it again", async () => {
  someoneChanges()
  await wait(1000)
  expect(known()).toBe("Tình Ca")
  expect(requests).toHaveLength(1)

  answer = () => json({ id: "s", name: "Tình Ta" })
  const pages = [open(), open()]
  expect(known()).toBe("Tình Ca")
  await wait(0)
  expect(known()).toBe("Tình Ta")
  expect(requests).toHaveLength(2)
  pages.forEach((page) => page.unsubscribe())
  await open()
  expect(requests).toHaveLength(2)
})

it("asks again for what nobody has looked at for a minute", async () => {
  await wait(50_000)
  const page = open()
  await wait(0)
  expect(requests).toHaveLength(1)
  // While a page uses it, the event stream says what is new.
  await wait(60_000)
  const other = open()
  await wait(0)
  expect(requests).toHaveLength(1)

  page.unsubscribe()
  other.unsubscribe()
  void open()
  await wait(0)
  expect(requests).toHaveLength(2)
})

it("shows it without a connection, and tries again with the next page", async () => {
  someoneChanges()
  answer = () => {
    throw new TypeError("Failed to fetch")
  }
  const page = open()
  await wait(10_000)
  expect(known()).toBe("Tình Ca")
  page.unsubscribe()

  answer = () => json({ id: "s", name: "Tình Ta" })
  void open()
  await wait(0)
  expect(known()).toBe("Tình Ta")
})

it("forgets what the server refuses: the reader was taken out of the show", async () => {
  someoneChanges()
  answer = () =>
    json({ status: 404, code: "not-found", reason: "not-found" }, 404)
  void open()
  await wait(0)
  expect(known()).toBeUndefined()
})

it("forgets it when nobody comes back within an hour, or somebody else signs in", async () => {
  someoneChanges()
  await wait(59 * 60_000)
  expect(known()).toBe("Tình Ca")
  await wait(2 * 60_000)
  expect(known()).toBeUndefined()

  const page = open()
  await page
  page.unsubscribe()
  someoneChanges()
  store.dispatch(api.util.resetApiState())
  expect(known()).toBeUndefined()
})

it("does not ask again for a search in the catalogue", async () => {
  const search = () =>
    store.dispatch(
      songsApi.endpoints.searchSongs.initiate({ wid: "w", q: "tình" })
    )
  const page = search()
  await page
  page.unsubscribe()
  const asked = requests.length
  await wait(5 * 60_000)
  void search()
  await wait(0)
  expect(requests).toHaveLength(asked)
})
