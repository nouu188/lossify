import { expect, it } from "vitest"

import { waitingLines } from "@/app/api/waiting-lines"

/** Answers in the order the test wants. */
function server() {
  const open: ((answer: string[] | null) => void)[] = []
  return {
    sent: () => open.length,
    send: () =>
      new Promise<string[] | null>((resolve) => void open.push(resolve)),
    async answer(which: number, value: string[] | null) {
      open[which](value)
      for (let i = 0; i < 9; i++) await Promise.resolve()
    },
  }
}
const add = (word: string) => (list: string[]) =>
  list.includes(word) ? list : [...list, word]

function setUp() {
  const lines = waitingLines<string[]>()
  const { send, sent, answer } = server()
  const page: string[][] = [["a"]]
  const now = () => page.at(-1)!
  const say = (word: string) =>
    lines.change("x", {
      now: now(),
      change: add(word),
      send,
      savedIn: (value) => value ?? undefined,
      show: (value) => void page.push(value),
    })
  return { lines, sent, answer, page, now, say }
}

it("sends one change after the other, and never shows less than what was done", async () => {
  const { say, sent, answer, page, now } = setUp()
  void say("b")
  void say("c")
  await Promise.resolve()
  expect(now()).toEqual(["a", "b", "c"])
  expect(sent()).toBe(1)
  await answer(0, ["a", "b"])
  expect(now()).toEqual(["a", "b", "c"])
  expect(sent()).toBe(2)
  await answer(1, ["a", "b", "c"])
  expect(page.slice(2).every((list) => list.length === 3)).toBe(true)
})

it("puts what waits on top of an answer that does not have it yet", async () => {
  const { lines, say } = setUp()
  void say("b")
  await Promise.resolve()
  expect(lines.shown("x", ["a", "z"], performance.now())).toEqual([
    "a",
    "z",
    "b",
  ])
})

it("does not show an answer that is older than the last one confirmed", async () => {
  const { lines, say, answer } = setUp()
  const askedAt = performance.now()
  void say("b")
  await Promise.resolve()
  await answer(0, ["a", "b"])
  expect(lines.shown("x", ["a"], askedAt)).toEqual(["a", "b"])
  expect(lines.shown("x", ["a", "b", "new"], performance.now())).toEqual([
    "a",
    "b",
    "new",
  ])
})

it("takes back only the change that was refused", async () => {
  const { say, answer, now } = setUp()
  void say("b")
  void say("c")
  await Promise.resolve()
  await answer(0, null)
  expect(now()).toEqual(["a", "c"])
})

it("goes on when a change no longer fits", () => {
  const { lines, now, page } = setUp()
  void lines.change("x", {
    now: now(),
    change: () => {
      throw new Error("The song is gone")
    },
    send: () => ["a"],
    savedIn: (value) => value,
    show: (value) => void page.push(value),
  })
  expect(now()).toEqual(["a"])
})
