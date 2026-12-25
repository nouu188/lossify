import { act, cleanup, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api, TAB_ID } from "@/app/api/base-api"
import { store } from "@/app/store"
import { useRealtime } from "@/app/realtime/use-realtime"
import { onlineChanged } from "@/features/app-state/app-state-slice"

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
  listeners = new Map<string, (message: { data: string }) => void>()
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
})
