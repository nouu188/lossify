import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Loop } from "@/pages/song/practice/loop"
import type { Media } from "@/pages/song/practice/media"
import { useTransport } from "@/pages/song/practice/use-transport"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** A player that stands wherever the test puts it, like a slow one that has not moved yet. */
function setup(loop: Loop | null = null) {
  let at = 0
  const media = {
    play: vi.fn(),
    pause: vi.fn(),
    seek: vi.fn(),
    setRate: vi.fn(),
    time: () => at,
    duration: () => 60,
    rates: [1],
  } satisfies Media
  const { result } = renderHook(() => useTransport(media, true, loop))
  const moveTo = (seconds: number, ms = 1000) => {
    at = seconds
    act(() => vi.advanceTimersByTime(ms))
  }
  return { media, transport: () => result.current, moveTo }
}

describe("useTransport", () => {
  it("goes back to the start of the loop once, however long the player takes", () => {
    const { media, transport, moveTo } = setup({
      label: "Verse",
      start: 15,
      end: 30,
    })
    moveTo(30, 300)
    expect(media.seek.mock.calls).toEqual([[15]])
    expect(transport().time).toBe(15)
  })

  it("starts a loop over when the recording ends, and leaves a finished song alone", () => {
    const outro = setup({ label: "Outro", start: 55, end: 60 })
    act(() => outro.transport().ended())
    expect(outro.media.seek).toHaveBeenCalledWith(55)
    expect(outro.media.play).toHaveBeenCalled()

    const plain = setup()
    act(() => plain.transport().ended())
    expect(plain.media.play).not.toHaveBeenCalled()
  })

  it("adds up quick jumps before the player has caught up", () => {
    const { media, transport, moveTo } = setup()
    moveTo(40)
    act(() => transport().seek(transport().now() - 10))
    act(() => transport().seek(transport().now() - 10))
    expect(media.seek).toHaveBeenLastCalledWith(20)
  })
})
