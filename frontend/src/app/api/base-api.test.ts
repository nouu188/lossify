import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { forgetServer } from "@/app/api/server-watch"
import { authApi } from "@/app/api/endpoints/auth"
import { clubApi } from "@/app/api/endpoints/club"
import { pictureSortApi } from "@/app/api/endpoints/picture-sort"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"
import { streamHeard } from "@/features/app-state/app-state-slice"
import { json, stubApi } from "@/test/api"

beforeEach(() => {
  forgetServer()
  store.dispatch(api.util.resetApiState())
})
afterEach(() => vi.unstubAllGlobals())

/** How often the page asks who the reader is, after leaving a show was answered with this. */
async function askedAfter(status: number, reason: string) {
  const requests = stubApi((request) =>
    request.method === "GET"
      ? json({ memberships: [] })
      : json({ status, code: "x", title: "x", reason }, status)
  )
  const me = store.dispatch(authApi.endpoints.getMe.initiate())
  await me
  await store.dispatch(
    spacesApi.endpoints.removeSpaceMember.initiate({ sid: "s", memberId: "m" })
  )
  await new Promise((resolve) => setTimeout(resolve, 50))
  me.unsubscribe()
  return requests.filter((r) => r.url.endsWith("/api/me")).length
}

it("loads the pages again when the server says that the reader may not do this", async () => {
  expect(await askedAfter(404, "not-found")).toBe(2)
})

it("leaves them alone when only the thing itself is gone", async () => {
  expect(await askedAfter(404, "person/not-here")).toBe(1)
})

// While one question is open, RTK Query loads nothing again: a hanging one would keep the whole page old.
it("gives up on a question that gets no answer, says that it is offline, and asks once more", async () => {
  vi.useFakeTimers()
  let isHanging = true
  const requests = stubApi((request) =>
    isHanging
      ? new Promise<Response>((_, reject) =>
          request.signal.addEventListener("abort", () =>
            reject(request.signal.reason as Error)
          )
        )
      : json({ memberships: [] })
  )
  const me = store.dispatch(authApi.endpoints.getMe.initiate())
  await vi.advanceTimersByTimeAsync(15_000)
  expect(store.getState().appState.online).toBe(false)
  isHanging = false
  await vi.advanceTimersByTimeAsync(3_000)
  await me
  // Besides whether the server is there, and whether anything is.
  expect(requests.filter(({ url }) => url.endsWith("/api/me"))).toHaveLength(2)
  expect(store.getState().appState.online).toBe(true)
  me.unsubscribe()
  vi.useRealTimers()
})

it("does not take one failed question for a lost connection while the event stream speaks", async () => {
  vi.useFakeTimers()
  store.dispatch(streamHeard(true))
  stubApi(() => {
    throw new TypeError("Failed to fetch")
  })
  const me = store.dispatch(authApi.endpoints.getMe.initiate())
  await vi.advanceTimersByTimeAsync(10_000)
  expect(store.getState().appState.online).toBe(true)
  // The stream is gone too: now it is one.
  store.dispatch(streamHeard(false))
  void me.refetch()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(store.getState().appState.online).toBe(false)
  store.dispatch(streamHeard(true))
  expect(store.getState().appState.online).toBe(true)
  store.dispatch(streamHeard(false))
  me.unsubscribe()
  vi.useRealTimers()
})

it("does not ask for the numbers of the club with every few pictures that somebody has sorted", async () => {
  const requests = stubApi(() => json({ left: 1, isYours: true }))
  const page = store.dispatch(clubApi.endpoints.getClubOverview.initiate("w"))
  await page
  const before = requests.length
  await store.dispatch(
    pictureSortApi.endpoints.savePortion.initiate({
      sid: "s",
      id: "p",
      body: { answers: [{ at: 0, answer: "choose" }] },
    })
  )
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(requests).toHaveLength(before + 1)
  page.unsubscribe()
})
