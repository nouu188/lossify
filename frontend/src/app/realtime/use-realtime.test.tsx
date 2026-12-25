import { act, cleanup, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api, TAB_ID } from "@/app/api/base-api"
import { authApi } from "@/app/api/endpoints/auth"
import { forgetEvents } from "@/app/api/last-event"
import { forgetServer, useStarting } from "@/app/api/server-watch"
import { store } from "@/app/store"
import { useRealtime } from "@/app/realtime/use-realtime"
import { onlineChanged } from "@/features/app-state/app-state-slice"
import { stubApi } from "@/test/api"

interface Said {
  data: string
  lastEventId?: string
}

/** Minimal EventSource: tests drive `onerror` and the listeners by hand. */
class FakeEventSource {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSED = 2
  static instances: FakeEventSource[] = []
  readyState = FakeEventSource.OPEN
  onerror: (() => void) | null = null
  closed = false
  url: string
  constructor(url: string) {
    this.url = url
    FakeEventSource.instances.push(this)
  }
  listeners = new Map<string, (message: Said) => void>()
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, listener)
  }
  close() {
    this.closed = true
    this.readyState = FakeEventSource.CLOSED
  }
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => hidden,
  })
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>{children}</Provider>
)

describe("useRealtime retries", () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    forgetServer()
    forgetEvents()
    FakeEventSource.instances = []
    vi.stubGlobal("EventSource", FakeEventSource)
    fetchMock = vi.fn(() =>
      Promise.resolve(new Response(null, { status: 200 }))
    )
    vi.stubGlobal("fetch", fetchMock)
    setHidden(false)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    setHidden(false)
    store.dispatch(onlineChanged(true))
  })

  it("polls /api/me after a stream error while visible, then reopens the stream", async () => {
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    expect(FakeEventSource.instances).toHaveLength(1)

    act(() => {
      const es = FakeEventSource.instances[0]
      es.readyState = FakeEventSource.CLOSED
      es.onerror?.()
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(fetchMock).toHaveBeenCalledWith("/api/me", expect.anything())
    expect(FakeEventSource.instances.length).toBeGreaterThan(1)
  })

  it("loads the page again instead of trying for ever, once the club has removed the reader", async () => {
    const invalidate = vi.spyOn(api.util, "invalidateTags")
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({ memberships: [{ memberId: "me-in-another-club" }] })
      )
    )
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    act(() => {
      const es = FakeEventSource.instances[0]
      es.readyState = FakeEventSource.CLOSED
      es.onerror?.()
    })
    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(FakeEventSource.instances).toHaveLength(1)
    expect(invalidate.mock.calls.some(([tags]) => tags?.includes("Me"))).toBe(
      true
    )
    invalidate.mockRestore()
  })

  it("goes on while the reader is still in the club", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ memberships: [{ memberId: "me-1" }] }))
    )
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    act(() => {
      const es = FakeEventSource.instances[0]
      es.readyState = FakeEventSource.CLOSED
      es.onerror?.()
    })
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(FakeEventSource.instances).toHaveLength(2)
  })

  it("does not poll /api/me or reconnect while the tab is hidden, and resumes when shown", async () => {
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })

    setHidden(true)
    act(() => {
      const es = FakeEventSource.instances[0]
      es.readyState = FakeEventSource.CLOSED
      es.onerror?.()
    })
    // Many retry windows pass while hidden: nothing is polled and no stream is opened.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60_000)
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(FakeEventSource.instances).toHaveLength(1)

    // Showing the tab reopens the stream (its hello event triggers the resync).
    setHidden(false)
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
    })
    expect(FakeEventSource.instances.length).toBeGreaterThan(1)
    expect(FakeEventSource.instances.at(-1)?.url).toContain("workspaceId=ws-1")
  })

  // The server closes the stream of a person whose role changed. This is how the page gets to know the new role.
  it("asks again who I am whenever a stream begins", async () => {
    const invalidate = vi.spyOn(api.util, "invalidateTags")
    const asked = () =>
      invalidate.mock.calls.filter(([tags]) => tags?.includes("Me")).length
    const hello = () =>
      FakeEventSource.instances.at(-1)!.listeners.get("hello")!({ data: "{}" })
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    hello()
    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(asked()).toBe(1)

    act(() => {
      const es = FakeEventSource.instances[0]
      es.readyState = FakeEventSource.CLOSED
      es.onerror?.()
    })
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(FakeEventSource.instances).toHaveLength(2)
    hello()
    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(asked()).toBe(2)
    invalidate.mockRestore()
  })

  // index.html asked for it before the stream began. A page opened later would show it, and nothing would correct it.
  it("throws away what nobody has used of the early answers once a stream has begun", async () => {
    window.__early = { "/api/spaces/s1/gear": Promise.resolve(new Response()) }
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(window.__early).toBeDefined()
    FakeEventSource.instances[0].listeners.get("hello")!({ data: "{}" })
    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(window.__early).toBeUndefined()
  })

  // Wi-Fi that hangs closes nothing: no error ever comes.
  it("opens a new stream when the old one has gone quiet, and says so only when that has no answer either", async () => {
    const isOnline = () => store.getState().appState.online
    const streams = FakeEventSource.instances
    const say = (type: string) =>
      streams.at(-1)!.listeners.get(type)!({ data: "{}" })
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    say("hello")
    for (let i = 0; i < 6; i++) {
      await act(() => vi.advanceTimersByTimeAsync(10_000))
      say("ping")
    }
    expect(streams).toHaveLength(1)

    await act(() => vi.advanceTimersByTimeAsync(16_000))
    expect(streams).toHaveLength(2)
    expect(streams[0].closed).toBe(true)
    expect(isOnline()).toBe(true)

    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    await act(() => vi.advanceTimersByTimeAsync(8_000))
    expect(streams[1].closed).toBe(true)
    expect(isOnline()).toBe(false)
    // It asks again and again, and opens nothing on a line that is dead.
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(fetchMock.mock.calls.length).toBeGreaterThan(3)
    expect(streams).toHaveLength(2)

    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ memberships: [{ memberId: "me-1" }] }))
    )
    // It asks again 6 to 18 s after the last time, by chance. The new stream says hello at once: one that stays quiet
    // for 8 s would be given up for the next.
    for (let s = 0; s < 18 && streams.length < 3; s++)
      await act(() => vi.advanceTimersByTimeAsync(1_000))
    expect(streams).toHaveLength(3)
    say("hello")
    expect(isOnline()).toBe(true)
  })

  it("does not call a phone offline that was only asleep", async () => {
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    FakeEventSource.instances[0].listeners.get("hello")!({ data: "{}" })
    setHidden(true)
    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect(store.getState().appState.online).toBe(true)
    expect(FakeEventSource.instances).toHaveLength(1)
    setHidden(false)
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
    })
    expect(FakeEventSource.instances).toHaveLength(2)
    expect(store.getState().appState.online).toBe(true)
  })

  it("leaves out only the changes that this tab made itself", async () => {
    const invalidate = vi.spyOn(api.util, "invalidateTags")
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    const [stream] = FakeEventSource.instances
    // How the server knows which tab this is.
    expect(stream.url).toContain(`tab=${TAB_ID}`)
    const change = async (more: object) => {
      invalidate.mockClear()
      const data = { entity: "songs", spaceId: "s1", ...more }
      stream.listeners.get("change")!({ data: JSON.stringify(data) })
      await act(() => vi.advanceTimersByTimeAsync(300))
      return invalidate.mock.calls.length
    }
    expect(await change({ yours: true })).toBe(0)
    expect(await change({})).toBe(1)
    invalidate.mockRestore()
  })

  it("loads the club's numbers again every few seconds, however many events come", async () => {
    const invalidate = vi.spyOn(api.util, "invalidateTags")
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    const songChanged = () =>
      FakeEventSource.instances[0].listeners.get("change")!({
        data: JSON.stringify({ entity: "songs", spaceId: "s1" }),
      })
    for (let i = 0; i < 10; i++) {
      songChanged()
      await vi.advanceTimersByTimeAsync(300)
    }
    const times = (tag: string) =>
      invalidate.mock.calls.filter(([tags]) => tags?.includes(tag as "Home"))
        .length
    expect(times("Home")).toBe(10)
    expect(times("ClubStats")).toBe(0)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(times("ClubStats")).toBe(1)
    invalidate.mockRestore()
  })

  /** How often everything was loaded again. */
  const spyOnLoads = () => {
    const invalidate = vi.spyOn(api.util, "invalidateTags")
    return {
      count: () =>
        invalidate.mock.calls.filter(([tags]) => tags?.includes("Me")).length,
      stop: () => invalidate.mockRestore(),
    }
  }
  const say = (type: string, lastEventId: string, data = "{}") =>
    act(() =>
      FakeEventSource.instances.at(-1)!.listeners.get(type)!({
        data,
        lastEventId,
      })
    )
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  /** Asks for something. The answer comes with `arrive`, and says which event was the last when the server began. */
  const ask = (lastEvent: string) => {
    let arrive = () => {}
    stubApi(
      () =>
        new Promise((resolve) => {
          const headers = { "X-Last-Event": lastEvent, "X-Trace-Id": "t" }
          arrive = () =>
            resolve(Response.json({ memberships: [] }, { headers }))
        })
    )
    void store.dispatch(
      authApi.endpoints.getMe.initiate(undefined, {
        forceRefetch: true,
        subscribe: false,
      })
    )
    return async () => {
      await pass(0)
      arrive()
      await pass(0)
    }
  }

  it("loads nothing twice when the page opens, unless something happened before the stream began", async () => {
    const loads = spyOnLoads()
    const open = async (answers: string[], stream: string) => {
      forgetEvents()
      const before = loads.count()
      for (const lastEvent of answers) await ask(lastEvent)()
      const { unmount } = renderHook(() => useRealtime("ws-1", "me-1"), {
        wrapper,
      })
      say("hello", stream)
      await pass(300)
      unmount()
      return loads.count() - before
    }
    expect(await open(["a-9", "a-9"], "a-9")).toBe(0)
    expect(await open(["a-9", "a-10"], "a-10")).toBe(1)
    expect(await open(["a-10", "a-9"], "a-10")).toBe(1)
    // The server was started again meanwhile.
    expect(await open(["a-9", "b-0"], "b-0")).toBe(1)
    expect(await open(["a-9"], "b-9")).toBe(1)
    // A server without this header.
    expect(await open([], "a-9")).toBe(1)
    loads.stop()
  })

  it("loads everything when an answer arrives after the stream has begun, and is older than it", async () => {
    const loads = spyOnLoads()
    await ask("a-9")()
    const late = ask("a-8")
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    say("hello", "a-9")
    await pass(300)
    expect(loads.count()).toBe(0)
    await late()
    await pass(300)
    expect(loads.count()).toBe(1)
    // Only the page that opens looks at that.
    await ask("a-8")()
    await pass(300)
    expect(loads.count()).toBe(1)
    loads.stop()
  })

  // A host ends every request after two minutes. So the server says good-bye before that, many times an hour.
  it("opens the next stream at a good-bye, and loads nothing again when nothing has happened", async () => {
    const loads = spyOnLoads()
    const streams = FakeEventSource.instances
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    say("hello", "a-1")
    await pass(300)
    expect(loads.count()).toBe(1)
    for (let round = 2; round < 6; round++) {
      say("ping", "a-1")
      say("bye", "a-1")
      expect(streams).toHaveLength(round)
      expect(streams[round - 2].closed).toBe(true)
      say("hello", "a-1")
      await pass(300)
    }
    expect(loads.count()).toBe(1)
    expect(fetchMock).not.toHaveBeenCalled()

    // Something happened between the two streams.
    say("bye", "a-1")
    say("hello", "a-2")
    await pass(300)
    expect(loads.count()).toBe(2)
    // The server has started again.
    say("bye", "a-2")
    say("hello", "b-0")
    await pass(300)
    expect(loads.count()).toBe(3)
    loads.stop()
  })

  it("loads everything after half an hour all the same: some answers change with the clock", async () => {
    const loads = spyOnLoads()
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    say("hello", "a-1")
    for (let i = 0; i < 181; i++) {
      await pass(10_000)
      say("ping", "a-1")
    }
    say("bye", "a-1")
    say("hello", "a-1")
    await pass(300)
    expect(loads.count()).toBe(2)
    loads.stop()
  })

  // The server ends the stream of somebody whose role has changed, without a good-bye.
  it("loads everything when a stream ended without a good-bye, whatever the id", async () => {
    const loads = spyOnLoads()
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    say("hello", "a-1")
    await pass(300)
    act(() => {
      const [es] = FakeEventSource.instances
      es.readyState = FakeEventSource.CONNECTING
      es.onerror?.()
    })
    say("hello", "a-1")
    await pass(300)
    expect(loads.count()).toBe(2)
    loads.stop()
  })

  it("waits for a server that is starting, and opens the stream once it is there", async () => {
    const phase = renderHook(() => useStarting()).result
    let isAwake = false
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url === "/favicon.svg" || isAwake
          ? new Response("{}", { headers: { "X-Trace-Id": "t" } })
          : new Response("<!doctype html>", {
              status: 502,
              headers: { "Content-Type": "text/html" },
            })
      )
    )
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    act(() => {
      const [es] = FakeEventSource.instances
      es.readyState = FakeEventSource.CLOSED
      es.onerror?.()
    })
    await pass(20_000)
    expect(phase.current).toBe("said")
    expect(store.getState().appState.online).toBe(true)
    // One question at a time, and no stream into the void.
    expect(FakeEventSource.instances).toHaveLength(1)
    isAwake = true
    await pass(3_100)
    expect(FakeEventSource.instances).toHaveLength(2)
    say("hello", "b-0")
    expect(phase.current).toBeNull()
  })

  // Nobody knows whether the host lets a stream through before it has ended.
  it("asks every half minute instead, when no stream gets through and everything else does", async () => {
    const loads = spyOnLoads()
    let id = "a-1"
    const last = () =>
      fetchMock.mock.calls.filter(([url]) =>
        String(url).startsWith("/api/events/last?workspaceId=ws-1")
      ).length
    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ id }, { headers: { "X-Trace-Id": "t" } }))
    )
    renderHook(() => useRealtime("ws-1", "me-1"), { wrapper })
    await pass(8_100)
    expect(FakeEventSource.instances).toHaveLength(2)
    await pass(8_100)
    expect(FakeEventSource.instances).toHaveLength(2)
    expect(last()).toBe(1)
    expect(loads.count()).toBe(1)
    expect(store.getState().appState.online).toBe(true)

    await pass(60_000)
    expect(last()).toBe(3)
    expect(loads.count()).toBe(1)
    id = "a-2"
    await pass(30_000)
    expect(loads.count()).toBe(2)

    // Nobody looks: nothing is asked. Shown again it tries one stream, and then asks at once.
    setHidden(true)
    await pass(10 * 60_000)
    expect(last()).toBe(4)
    setHidden(false)
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
    })
    expect(FakeEventSource.instances).toHaveLength(3)
    await pass(8_100)
    expect(FakeEventSource.instances).toHaveLength(3)
    expect(last()).toBe(5)
    loads.stop()
  })
})
