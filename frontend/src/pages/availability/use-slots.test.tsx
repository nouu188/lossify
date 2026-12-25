import {
  act,
  cleanup,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { ChangeFreeTimeInput, MeDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { type FreeTimeChange, HOUR, type Interval } from "@/contracts/logic"
import {
  aTime,
  openFreeTime,
  toRange,
} from "@/pages/availability/free-time.fixture"
import { notify } from "@/lib/notify"
import { NOW } from "@/lib/overview.fixture"
import { useSlots } from "@/pages/availability/use-slots"
import { json, stubApi } from "@/test/api"
import { en } from "@/test/setup-texts"

const wrapper = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>
    {children}
    <Toaster />
  </Provider>
)
/** For a second page: there is one place for messages. */
const Provided = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>{children}</Provider>
)
const range = {
  from: "2026-12-21T00:00:00.000Z",
  to: "2027-01-18T00:00:00.000Z",
}
/** An hour of the evening of 30 December in the club, and of the days after it. */
const hour = (n: number, day = 0): Interval => {
  const start = Date.parse("2026-12-30T00:00:00+07:00") + (day * 24 + n) * HOUR
  return { start, end: start + HOUR }
}
const from = (first: number, last: number) => ({
  start: hour(first).start,
  end: hour(last).start,
})
const add = (...add: Interval[]): FreeTimeChange => ({ add, remove: [] })
const remove = (...remove: Interval[]): FreeTimeChange => ({ add: [], remove })
const morning = from(8, 12)
const evening = from(18, 21)
const EVENING = aTime("2026-12-30", "18:00", "22:00")

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
})
afterEach(() => {
  // What was not saved lives as long as its message.
  act(() => notify.clear())
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const signIn = () => {
  const me = {
    user: { id: "u" },
    memberships: [{ workspaceId: "w", memberId: "me" }],
  } as unknown as MeDto
  return act(
    async () =>
      void (await store.dispatch(
        authApi.util.upsertQueryData("getMe", undefined, me)
      ))
  )
}
async function open(club: ReturnType<typeof openFreeTime>) {
  await club.signIn()
  const { result } = renderHook(() => useSlots(range), { wrapper })
  await waitFor(() => expect(result.current.isReady).toBe(true))
  return {
    slots: () => result.current.slots,
    change: (...edits: FreeTimeChange[]) =>
      act(() => edits.forEach((edit) => result.current.change(edit))),
    saved: () => waitFor(() => expect(result.current.status).toBe("saved")),
  }
}
/** The bodies that were sent to the server. The fixture reads the requests themselves. */
function noteChanges(club: ReturnType<typeof openFreeTime>) {
  const sent: Promise<ChangeFreeTimeInput>[] = []
  const answer = club.refusal
  club.refusal = (request) => {
    sent.push(request.clone().json())
    return answer?.(request) ?? null
  }
  return () => Promise.all(sent)
}
const inMs = ({ startsAt, endsAt }: { startsAt: string; endsAt: string }) => ({
  start: Date.parse(startsAt),
  end: Date.parse(endsAt),
})
const tryAgain = () =>
  act(() => screen.getByRole("button", { name: "Try again" }).click())
const notSaved = () => screen.findByText("Couldn't save your free time.")

it("offers no second try for free time that the server refuses", async () => {
  stubApi((request) =>
    request.method === "GET"
      ? json({ slots: [], help: null })
      : json({ status: 403, code: "x", title: "x", reason: "forbidden" }, 403)
  )
  await signIn()
  const { result } = renderHook(() => useSlots(range), { wrapper })
  await waitFor(() => expect(result.current.isReady).toBe(true))
  act(() => result.current.change(add(morning)))
  expect(await screen.findByText(en.core.problems.forbidden)).toBeVisible()
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
})

it("says so in a toast when free time was not saved, and saves it on Retry", async () => {
  const club = openFreeTime({ me: [EVENING] })
  const board = await open(club)
  club.refusal = () => json({}, 503)
  board.change(remove(hour(19)))
  expect(board.slots()).toEqual([from(18, 19), from(20, 22)])

  expect(await notSaved()).toBeVisible()
  expect(board.slots()).toEqual([from(18, 22)])
  expect(club.hours("me")).toEqual([EVENING])

  club.refusal = null
  await tryAgain()
  await board.saved()
  expect(board.slots()).toEqual([from(18, 19), from(20, 22)])
  expect(club.hours("me")).toHaveLength(2)
})

it("changes nothing more when somebody tries again and it was saved the first time", async () => {
  const club = openFreeTime({ me: [EVENING] })
  const board = await open(club)
  // The server saves it, and its answer is lost on the way.
  const lost = () => {
    club.people.set("me", {
      slots: [{ id: "left", ...aTime("2026-12-30", "18:00", "21:00") }],
      help: null,
    })
    return json({}, 502)
  }
  club.refusal = lost
  board.change(remove(hour(21)))
  expect(await notSaved()).toBeVisible()
  await waitFor(() => expect(board.slots()).toEqual([evening]))
  // Twice in a row, and the second time it gets through.
  await tryAgain()
  await waitFor(() =>
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1)
  )
  club.refusal = null
  await tryAgain()
  await board.saved()
  expect(board.slots()).toEqual([evening])
  expect(club.hours("me").map(inMs)).toEqual([evening])
})

it("sends what is tapped meanwhile as one change, however often an hour changes", async () => {
  const club = openFreeTime({ me: [EVENING] })
  const board = await open(club)
  const sent = noteChanges(club)
  board.change(
    remove(hour(18)),
    add(hour(9)),
    add(hour(10)),
    remove(hour(10)),
    add(hour(11)),
    add(hour(10)),
    remove(hour(20)),
    add(hour(20))
  )
  const wanted = [from(9, 12), from(19, 22)]
  expect(board.slots()).toEqual(wanted)
  await board.saved()
  expect(club.hours("me").map(inMs)).toEqual(wanted)
  expect(board.slots()).toEqual(wanted)
  // The first goes at once, without a look at the list.
  const [first, second, ...more] = await sent()
  expect(more).toEqual([])
  expect(first).toEqual({ add: [], remove: [toRange(hour(18))] })
  expect(second).toEqual({
    add: [toRange(from(9, 12)), toRange(hour(20))],
    remove: [],
  })
})

it("sends no more in one request than the server takes", async () => {
  const club = openFreeTime()
  const board = await open(club)
  const sent = noteChanges(club)
  const most = LIMITS.freeTimeRangesPerChange
  const hours = Array.from({ length: most + 10 }, (_, i) => hour(2 * i))
  board.change(...hours.map((one) => add(one)))
  await board.saved()
  expect((await sent()).map((body) => body.add.length)).toEqual([1, most, 9])
  expect(club.hours("me")).toHaveLength(most + 10)
})

it("sends a block that is longer than the server takes in pieces", async () => {
  const club = openFreeTime({ me: [aTime("2026-12-30", "08:00", "23:00")] })
  const board = await open(club)
  const sent = noteChanges(club)
  const long = { start: hour(7).start, end: hour(7).start + 20 * HOUR }
  board.change(add(long))
  expect(board.slots()).toEqual([long])
  await board.saved()
  const [{ add: pieces }] = await sent()
  expect(pieces.map(inMs)).toEqual([
    { start: long.start, end: long.start + 16 * HOUR },
    { start: long.start + 16 * HOUR, end: long.end },
  ])
  expect(board.slots()).toEqual([long])
})

it("leaves out what is over, and saves the rest", async () => {
  const club = openFreeTime({ me: [EVENING] })
  const board = await open(club)
  // It waits for the request before it, and one of its hours ends meanwhile.
  club.refusal = () => {
    vi.setSystemTime(hour(30).start)
    return null
  }
  const sent = noteChanges(club)
  board.change(remove(hour(18)), add(hour(9), from(9, 34)), remove(hour(7)))
  await board.saved()
  const [, ...later] = await sent()
  // Of the 25 hours the first 16 are one piece.
  expect(later).toEqual([
    {
      add: [toRange({ start: hour(25).start, end: hour(34).start })],
      remove: [],
    },
  ])
})

it("sends nothing when all of it is over", async () => {
  const club = openFreeTime({ me: [EVENING] })
  const board = await open(club)
  vi.setSystemTime(hour(23).start)
  const sent = noteChanges(club)
  board.change(remove(from(18, 22)))
  await board.saved()
  expect(await sent()).toEqual([])
  expect(board.slots()).toEqual([from(18, 22)])
})

it("does not call it unsaved when only the list cannot be read after it", async () => {
  let isDown = false
  const club = openFreeTime({ me: [EVENING] })
  const board = await open(club)
  const answer = globalThis.fetch
  vi.stubGlobal("fetch", async (request: Request) =>
    isDown && request.method === "GET" ? json({}, 404) : answer(request)
  )
  isDown = true
  board.change(remove(hour(19)))
  await board.saved()
  const wanted = [from(18, 19), from(20, 22)]
  expect(club.hours("me").map(inMs)).toEqual(wanted)
  expect(board.slots()).toEqual(wanted)
  expect(screen.queryByText("Couldn't save your free time.")).toBeNull()

  // The next list is the truth again, also about what somebody else has changed since.
  isDown = false
  vi.setSystemTime(NOW + 1000)
  club.people.set("me", {
    slots: [{ id: "new", ...aTime("2026-12-30", "18:00", "21:00") }],
    help: null,
  })
  await club.refresh()
  await waitFor(() => expect(board.slots()).toEqual([evening]))
})

it("keeps what came before it when a later change is not saved", async () => {
  const club = openFreeTime({ me: [EVENING] })
  const board = await open(club)
  let count = 0
  club.refusal = () => (++count === 2 ? json({}, 503) : null)
  board.change(remove(hour(18)), remove(hour(21)))
  expect(await notSaved()).toBeVisible()
  expect(club.hours("me").map(inMs)).toEqual([from(19, 22)])
  await waitFor(() => expect(board.slots()).toEqual([from(19, 22)]))
  await tryAgain()
  await board.saved()
  expect(board.slots()).toEqual([from(19, 21)])
})

describe("what could not be saved", () => {
  const button = () => screen.queryByRole("button", { name: "Try again" })

  it("does not come back over what was tapped after it", async () => {
    const club = openFreeTime()
    const board = await open(club)
    club.refusal = () => json({}, 503)
    board.change(add(from(8, 12), from(18, 21)))
    await notSaved()
    club.refusal = null
    board.change(add(hour(19)))
    await board.saved()
    board.change(remove(hour(19), hour(9)))
    await tryAgain()
    const wanted = [hour(8), from(10, 12), hour(18), hour(20)]
    await waitFor(() => expect(club.hours("me").map(inMs)).toEqual(wanted))
    expect(board.slots()).toEqual(wanted)
  })

  it("is not offered any more once all of its hours were tapped again, also on another page", async () => {
    const club = openFreeTime({ me: [EVENING] })
    const board = await open(club)
    club.refusal = () => json({}, 503)
    board.change(remove(hour(19)))
    await notSaved()
    club.refusal = null
    const later = renderHook(() => useSlots(range), { wrapper: Provided })
    act(() => later.result.current.change(add(hour(19))))
    await waitFor(() => expect(button()).toBeNull())
    expect(club.hours("me")).toEqual([EVENING])
  })

  it("is sent once, however often somebody presses while the message fades", async () => {
    const club = openFreeTime()
    const board = await open(club)
    club.refusal = () => json({}, 503)
    board.change(add(morning))
    await notSaved()
    club.refusal = null
    const sent = noteChanges(club)
    const again = button()!
    act(() => {
      again.click()
      again.click()
    })
    await board.saved()
    expect(await sent()).toHaveLength(1)
  })

  it("is one message with one button, however often it fails", async () => {
    const club = openFreeTime()
    const board = await open(club)
    club.refusal = () => json({}, 503)
    board.change(add(hour(8)))
    await notSaved()
    board.change(add(hour(10)))
    expect(
      await screen.findByText("Couldn't save 2 changes to your free time.")
    ).toBeVisible()
    board.change(add(hour(12)))
    await screen.findByText("Couldn't save 3 changes to your free time.")
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(
        1
      )
    )
    club.refusal = null
    await tryAgain()
    await board.saved()
    const all = [hour(8), hour(10), hour(12)]
    expect(club.hours("me").map(inMs)).toEqual(all)
    expect(board.slots()).toEqual(all)
  })

  it("stays offered when somebody else's hours are tapped", async () => {
    const club = openFreeTime({ me: [EVENING], an: [] })
    const board = await open(club)
    club.refusal = () => json({}, 503)
    board.change(remove(hour(19)))
    await notSaved()
    club.refusal = null
    const an = { memberId: "an", name: "An" }
    const theirs = renderHook(() => useSlots(range, an), { wrapper: Provided })
    act(() => theirs.result.current.change(add(hour(19))))
    await waitFor(() => expect(club.hours("an")).toHaveLength(1))
    expect(button()).toBeVisible()
  })
})

it("sends all that waits at once when the tab is closed", async () => {
  const club = openFreeTime()
  const board = await open(club)
  const sent = noteChanges(club)
  const state = vi.spyOn(document, "visibilityState", "get")
  const leave = () =>
    act(() => {
      state.mockReturnValue("hidden")
      document.dispatchEvent(new Event("visibilitychange"))
    })
  board.change(add(hour(8)), add(hour(10)), add(hour(12)), remove(hour(8)))
  leave()
  await board.saved()
  const [first, rest] = await sent()
  expect(first.add).toEqual([toRange(hour(8))])
  expect(rest).toEqual({
    add: [toRange(hour(10)), toRange(hour(12))],
    remove: [toRange(hour(8))],
  })
  const changes = club.requests.filter(({ method }) => method === "POST")
  expect(changes.every(({ keepalive }) => keepalive)).toBe(true)
  expect(club.hours("me").map(inMs)).toEqual([hour(10), hour(12)])
  // Now nothing waits any more.
  leave()
  await act(async () => {})
  expect(await sent()).toHaveLength(3)
  state.mockRestore()
})

describe("for somebody else", () => {
  const an = { memberId: "an", name: "An" }

  it("reads and saves at their address, and goes on when the sheet is gone", async () => {
    const club = openFreeTime({ me: [], an: [] })
    await club.signIn()
    const { result, unmount } = renderHook(() => useSlots(range, an), {
      wrapper,
    })
    await waitFor(() => expect(result.current.isReady).toBe(true))
    act(() => result.current.change(add(morning)))
    act(() => result.current.change(add(evening)))
    unmount()
    await waitFor(() => expect(club.hours("an")).toHaveLength(2))
    expect(club.hours("me")).toEqual([])
    expect(club.requests.every(({ url }) => url.includes("/members/an/"))).toBe(
      true
    )
  })

  it("says whose free time was not saved", async () => {
    const club = openFreeTime({ an: [] })
    club.refusal = () => json({}, 503)
    await club.signIn()
    const { result } = renderHook(() => useSlots(range, an), { wrapper })
    await waitFor(() => expect(result.current.isReady).toBe(true))
    act(() => result.current.change(add(morning)))
    expect(
      await screen.findByText("Couldn't save An's free time.")
    ).toBeVisible()
  })
})
