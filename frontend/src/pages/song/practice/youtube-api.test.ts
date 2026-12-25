import { afterEach, beforeEach, expect, it, vi } from "vitest"

import {
  loadYouTubeApi,
  youTubeProblem,
} from "@/pages/song/practice/youtube-api"

const scripts = () =>
  document.head.querySelectorAll('script[src*="iframe_api"]')

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  window.YT = undefined
})

it("gives up on a half-loaded player, and starts clean the next time", async () => {
  const first = loadYouTubeApi()
  const failed = expect(first).rejects.toThrow()
  // The first script ran; the one it asks for never comes.
  window.YT = {} as typeof window.YT
  await vi.advanceTimersByTimeAsync(10_000)
  await failed
  expect(window.YT).toBeUndefined()
  expect(scripts()).toHaveLength(0)

  const second = loadYouTubeApi()
  expect(scripts()).toHaveLength(1)
  const api = {} as NonNullable<typeof window.YT>
  window.YT = api
  window.onYouTubeIframeAPIReady?.()
  await expect(second).resolves.toBe(api)
})

it("knows why a video does not play", () => {
  expect([100, 101, 150, 5].map(youTubeProblem)).toEqual([
    "removed",
    "onlyThere",
    "onlyThere",
    "failed",
  ])
})
