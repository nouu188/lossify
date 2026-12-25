import { act, cleanup, render } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import type { SaveSortInput } from "@/contracts/api"
import AnswerSender from "@/pages/show/pictures/sort/answer-sender"
import {
  changeWaiting,
  showsWaiting,
} from "@/pages/show/pictures/sort/sort-waiting"
import { json, stubApi } from "@/test/api"

const open = () =>
  render(
    <Provider store={store}>
      <AnswerSender />
    </Provider>
  )
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  changeWaiting("s", () => ({ a: { 0: "choose", 1: "skip" } }))
  changeWaiting("t", () => ({ b: { 4: "best" } }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("sends what the sorting page could not, of every show", async () => {
  const sent: Record<string, SaveSortInput["answers"]> = {}
  stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    sent[pathname.split("/").slice(3).join("/")] = (
      (await request.json()) as SaveSortInput
    ).answers
    return json({ left: 1, isYours: true })
  })
  open()
  await wait(1000)
  // Whatever the page needs itself goes first.
  expect(sent).toEqual({})
  await wait(1500)
  expect(Object.values(sent)).toEqual([
    [
      { at: 0, answer: "choose" },
      { at: 1, answer: "skip" },
    ],
    [{ at: 4, answer: "best" }],
  ])
  expect(showsWaiting()).toEqual([])
})

it("keeps them when nobody answers, and stops with the page", async () => {
  const requests = stubApi(() => {
    throw new TypeError("Failed to fetch")
  })
  const { unmount } = open()
  await wait(3000)
  expect(requests.length).toBeGreaterThan(0)
  expect(showsWaiting().toSorted()).toEqual(["s", "t"])
  unmount()
  const before = requests.length
  await wait(120_000)
  expect(requests).toHaveLength(before)
})
