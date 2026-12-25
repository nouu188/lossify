import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { personLoggedOut } from "@/app/session/device-owner"
import type { SortSavedDto } from "@/contracts/api"
import type { ApiError } from "@/lib/problem"
import { createSortQueue } from "@/pages/show/pictures/sort/sort-queue"
import {
  readWaiting,
  showsWaiting,
} from "@/pages/show/pictures/sort/sort-waiting"
import type { Answers } from "@/pages/show/pictures/sort/sorting"

const SAVED: SortSavedDto = { left: 7, isYours: true }
const refused = (
  status: ApiError["status"],
  retryAfter?: number
): ApiError => ({
  status,
  problem: null,
  offline: status === "FETCH_ERROR",
  retryAfter,
})

const stops: (() => void)[] = []
function open() {
  const send = vi.fn<
    (
      portion: string,
      answers: Answers,
      isLeaving: boolean
    ) => Promise<SortSavedDto>
  >(async () => SAVED)
  const [onSaved, onGone, onChange] = [vi.fn(), vi.fn(), vi.fn()]
  const queue = createSortQueue({ spaceId: "s", send, onChange })
  const stop = queue.start({ onSaved, onGone })
  stops.push(stop)
  /** One answer for each place. */
  const say = (...places: number[]) => {
    for (const at of places) queue.add("p", [{ at, answer: "choose" }])
  }
  const sent = () =>
    send.mock.calls.map(([, answers]) => answers.map(({ at }) => at))
  return { queue, stop, send, say, sent, onSaved, onGone, onChange }
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => {
  stops.splice(0).forEach((stop) => stop())
  vi.useRealTimers()
})

describe("sending the answers", () => {
  it("waits for five of them", async () => {
    const { say, sent, onSaved, queue } = open()
    say(0, 1, 2, 3)
    await wait(0)
    expect(sent()).toEqual([])
    say(4)
    await wait(0)
    expect(sent()).toEqual([[0, 1, 2, 3, 4]])
    expect(onSaved).toHaveBeenCalledWith("p", SAVED)
    expect(queue.size()).toBe(0)
    expect(localStorage).toHaveLength(0)
  })

  it("or for five seconds after the first one", async () => {
    const { say, sent } = open()
    say(0)
    await wait(3000)
    say(1)
    await wait(1900)
    expect(sent()).toEqual([])
    await wait(200)
    expect(sent()).toEqual([[0, 1]])
  })

  it("sends one request at a time, and keeps what changed meanwhile", async () => {
    const { queue, send, say, sent } = open()
    let answer = () => {}
    send.mockImplementationOnce(
      () => new Promise((done) => (answer = () => done(SAVED)))
    )
    say(0, 1, 2, 3, 4)
    queue.add("p", [
      { at: 4, answer: "skip" },
      { at: 5, answer: "choose" },
    ])
    const all = queue.flush()
    await wait(0)
    expect(sent()).toHaveLength(1)
    answer()
    expect(await all).toBe(true)
    expect(send.mock.calls[1][1]).toEqual([
      { at: 4, answer: "skip" },
      { at: 5, answer: "choose" },
    ])
  })

  it("sends at once when the page goes away, also beside another request", async () => {
    const { queue, send, say } = open()
    send.mockImplementationOnce(() => new Promise(() => {}))
    say(0, 1, 2, 3, 4)
    void queue.leave()
    expect(send.mock.calls.map(([, , isLeaving]) => isLeaving)).toEqual([
      false,
      true,
    ])
    await wait(0)
    expect(queue.size()).toBe(0)
  })
})

describe("answers that do not arrive", () => {
  it("wait 2, 4, 8 … 60 seconds, and for the connection", async () => {
    const { queue, send, say, sent } = open()
    send.mockRejectedValue(refused("FETCH_ERROR"))
    say(0, 1, 2, 3, 4)
    await wait(0)
    expect(queue.isHeldUp()).toBe(true)
    // More answers do not make it try more often.
    say(5, 6, 7, 8, 9)
    await wait(1900)
    expect(sent()).toHaveLength(1)
    await wait(200)
    expect(sent()).toHaveLength(2)
    await wait(4000)
    expect(sent()).toHaveLength(3)
    await wait(60_000 * 5)
    const before = sent().length
    await wait(59_000)
    expect(sent().length - before).toBeLessThanOrEqual(1)

    send.mockResolvedValue(SAVED)
    window.dispatchEvent(new Event("online"))
    await wait(0)
    expect(sent().at(-1)).toHaveLength(10)
    expect(queue.isHeldUp()).toBe(false)
    expect(queue.size()).toBe(0)
  })

  it("wait as long as the server says", async () => {
    const { send, say, sent } = open()
    send.mockRejectedValueOnce(refused(429, 20))
    say(0, 1, 2, 3, 4)
    await wait(19_000)
    expect(sent()).toHaveLength(1)
    await wait(1100)
    expect(sent()).toHaveLength(2)
  })

  it("stay for the next visit when somebody was signed out", async () => {
    const { stop, send, say, sent } = open()
    send.mockRejectedValueOnce(refused(401))
    say(0, 1, 2, 3, 4)
    await wait(120_000)
    expect(sent()).toHaveLength(1)
    stop()

    const next = open()
    expect(next.queue.of("p")).toHaveLength(5)
    expect(await next.queue.flush()).toBe(true)
    expect(next.sent()).toEqual([[0, 1, 2, 3, 4]])
  })

  it.each([400, 403, 404, 409, 422])(
    "go when the server refuses them, and the next ones go out: %s",
    async (status) => {
      const { queue, send, say, onGone } = open()
      send.mockRejectedValueOnce(refused(status))
      say(0, 1, 2, 3)
      queue.add("other", [{ at: 0, answer: "skip" }])
      await wait(0)
      expect(onGone).toHaveBeenCalledExactlyOnceWith("p")
      expect(send.mock.calls.map(([portion]) => portion)).toEqual([
        "p",
        "other",
      ])
      expect(queue.size()).toBe(0)
      expect(queue.isHeldUp()).toBe(false)
    }
  )

  it("go with the person who gave them", async () => {
    const { say } = open()
    say(0)
    expect(localStorage).toHaveLength(1)
    personLoggedOut()
    expect(localStorage).toHaveLength(0)
  })

  it("stay when another tab has some of the same show", async () => {
    const [one, two] = [open(), open()]
    one.send.mockRejectedValue(refused("FETCH_ERROR"))
    one.say(0)
    two.say(1, 2, 3, 4, 5)
    await wait(0)
    // Theirs are sent and gone, and nothing else.
    expect(two.sent()).toEqual([[1, 2, 3, 4, 5]])
    expect(readWaiting("s")).toEqual({ p: { 0: "choose" } })
    expect(showsWaiting()).toEqual(["s"])
  })
})
