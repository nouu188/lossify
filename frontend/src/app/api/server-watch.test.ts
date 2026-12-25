import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { authApi } from "@/app/api/endpoints/auth"
import { availabilityApi } from "@/app/api/endpoints/availability"
import { spacesApi } from "@/app/api/endpoints/spaces"
import {
  forgetServer,
  heard,
  isFromProxy,
  useHeldChanges,
  useStarting,
} from "@/app/api/server-watch"
import { store } from "@/app/store"
import { because } from "@/contracts/problems"
import { onlineChanged } from "@/features/app-state/app-state-slice"
import { isApiError } from "@/lib/problem"
import { json, stubApi } from "@/test/api"

const MINUTE = 60_000

/** The page that a host sends for a server that is still starting. Nobody has written down with which status. */
const hostPage = (status: number) =>
  new Response("<!doctype html><title>Starting</title>", {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  })
const never = (request: Request) =>
  new Promise<Response>((_, reject) =>
    request.signal.addEventListener("abort", () =>
      reject(new DOMException("Aborted", "AbortError"))
    )
  )
const me = { user: { id: "u" }, memberships: [] }

/** A host in front of a server that sleeps or is awake. The small file of the page always comes. */
function hostWith(answers: {
  asleep: (request: Request) => Response | Promise<Response>
  awake?: (request: Request) => Response | Promise<Response>
  file?: () => Response | Promise<Response>
}) {
  const host = { isAwake: false }
  const requests = stubApi((request) => {
    if (request.url.endsWith("/favicon.svg"))
      return answers.file?.() ?? new Response(null, { status: 200 })
    if (!host.isAwake) return answers.asleep(request)
    if (request.url.endsWith("/api/health")) return json({ status: "ok" })
    return answers.awake?.(request) ?? json(me)
  })
  const asked = (end: string) =>
    requests.filter(({ method, url }) => `${method} ${url}`.endsWith(end))
      .length
  return { host, requests, asked }
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const starting = () => renderHook(() => useStarting()).result
const askMe = () => store.dispatch(authApi.endpoints.getMe.initiate())
const leaveShow = () =>
  store.dispatch(
    spacesApi.endpoints.removeSpaceMember.initiate({ sid: "s", memberId: "m" })
  )

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (hidden ? "hidden" : "visible"),
  })
  document.dispatchEvent(new Event("visibilitychange"))
}

beforeEach(() => {
  vi.useFakeTimers()
  forgetServer()
  store.dispatch(api.util.resetApiState())
  store.dispatch(onlineChanged(true))
})
afterEach(async () => {
  forgetServer()
  // What still watches ends with its next step.
  await vi.advanceTimersByTimeAsync(20_000)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("whose answer it is", () => {
  const with_ = (status: number, headers: Record<string, string> = {}) =>
    new Response("", { status, headers })
  it("is a proxy's, when it speaks for a server that is not there", () => {
    expect(isFromProxy(with_(502))).toBe(true)
    expect(isFromProxy(with_(503))).toBe(true)
    expect(isFromProxy(with_(504))).toBe(true)
    expect(isFromProxy(hostPage(200))).toBe(true)
    expect(isFromProxy(hostPage(500))).toBe(true)
  })
  it("is ours with an id, whatever it says, and a refusal of the host is no sleeping server", () => {
    expect(isFromProxy(with_(503, { "X-Trace-Id": "t" }))).toBe(false)
    expect(isFromProxy(json(me))).toBe(false)
    expect(isFromProxy(hostPage(403))).toBe(false)
    expect(isFromProxy(with_(500))).toBe(false)
    expect(isFromProxy(with_(429))).toBe(false)
  })
})

describe("a question to a server that is starting", () => {
  it.each([
    ["a page with 503", () => hostPage(503)],
    ["a page that says OK", () => hostPage(200)],
    ["502 without a word", () => new Response(null, { status: 502 })],
    [
      "our own server that is not ready",
      () => json({ status: 503, code: "x", ...because("server-waking") }, 503),
    ],
  ])("waits for it and is answered then: %s", async (_name, asleep) => {
    const phase = starting()
    const { host, asked } = hostWith({ asleep })
    const query = askMe()
    await pass(3_900)
    expect(phase.current).toBe("held")
    await pass(200)
    expect(phase.current).toBe("said")
    await pass(MINUTE)
    // It looks at the server alone, not at everything that waits.
    expect(asked("/api/me")).toBeLessThanOrEqual(
      asleep().status === 503 ? 23 : 1
    )
    expect(store.getState().appState.online).toBe(true)
    expect(authApi.endpoints.getMe.select()(store.getState()).isLoading).toBe(
      true
    )

    host.isAwake = true
    await pass(3_100)
    expect((await query).data).toEqual(me)
    expect(phase.current).toBeNull()
    query.unsubscribe()
  })

  it("says nothing about a start that is over in a moment", async () => {
    const seen: unknown[] = []
    renderHook(() => seen.push(useStarting()))
    const { host } = hostWith({ asleep: () => hostPage(502) })
    const query = askMe()
    await pass(1_000)
    host.isAwake = true
    await pass(2_100)
    await query
    expect(seen).not.toContain("said")
    query.unsubscribe()
  })

  it("is held by the host: people hear of it all the same", async () => {
    const phase = starting()
    const { host } = hostWith({ asleep: never })
    const query = askMe()
    await pass(4_000)
    expect(phase.current).toBeNull()
    await pass(3_100)
    expect(phase.current).toBe("said")
    host.isAwake = true
    await pass(15_000)
    expect((await query).data).toEqual(me)
    query.unsubscribe()
  })

  it("asks less often after three minutes, and says that it takes longer", async () => {
    const phase = starting()
    const { host, asked } = hostWith({ asleep: () => hostPage(502) })
    const query = askMe()
    await pass(3 * MINUTE + 5_000)
    expect(phase.current).toBe("long")
    const before = asked("/api/health")
    expect(before).toBeGreaterThan(50)
    await pass(MINUTE)
    expect(asked("/api/health") - before).toBeLessThanOrEqual(5)
    host.isAwake = true
    await pass(15_100)
    expect((await query).data).toEqual(me)
    query.unsubscribe()
  })

  it("hardly asks a server that has been stopped, but at once when somebody wants something", async () => {
    const { host, asked } = hostWith({ asleep: () => hostPage(503) })
    const query = askMe()
    await pass(10 * MINUTE + 20_000)
    const [before, files] = [asked("/api/health"), asked("/favicon.svg")]
    await pass(60 * MINUTE)
    expect(asked("/api/health") - before).toBeLessThanOrEqual(13)
    // It is known what it is: the connection works.
    expect(asked("/favicon.svg")).toBe(files)
    expect(files).toBeLessThanOrEqual(1)

    const now = asked("/api/health")
    const change = leaveShow()
    await pass(3_100)
    expect(asked("/api/health")).toBe(now + 1)
    setHidden(true)
    setHidden(false)
    await pass(3_100)
    expect(asked("/api/health")).toBe(now + 2)
    host.isAwake = true
    await pass(5 * MINUTE)
    expect((await query).data).toEqual(me)
    await change
    query.unsubscribe()
  })

  it("does not ask while nobody looks at the page", async () => {
    const { host, asked } = hostWith({ asleep: () => hostPage(502) })
    const query = askMe()
    await pass(4_000)
    setHidden(true)
    await pass(4_000)
    const before = asked("/api/health")
    await pass(30 * MINUTE)
    expect(asked("/api/health")).toBe(before)
    host.isAwake = true
    setHidden(false)
    await pass(100)
    expect((await query).data).toEqual(me)
    query.unsubscribe()
  })
})

describe("what is no sleeping server", () => {
  it("is a device without a connection: nothing arrives, not even a file of the page", async () => {
    const phase = starting()
    const fails = () => Promise.reject(new TypeError("Failed to fetch"))
    hostWith({ asleep: fails, file: fails })
    const query = askMe()
    await pass(10_000)
    const { error } = await query
    expect(isApiError(error) && error.offline).toBe(true)
    expect(store.getState().appState.online).toBe(false)
    expect(phase.current).toBeNull()
    query.unsubscribe()
  })

  it("is a fault of our own server", async () => {
    const phase = starting()
    const { asked } = hostWith({
      asleep: () => json({ status: 500, code: "internal" }, 500),
    })
    const query = askMe()
    await pass(10_000)
    expect((await query).error).toMatchObject({ status: 500 })
    // Twice more, as always.
    expect(asked("/api/me")).toBe(3)
    expect(phase.current).toBeNull()
    query.unsubscribe()
  })

  it("is a slow answer of a server that says that it is there", async () => {
    const phase = starting()
    const { host } = hostWith({
      asleep: never,
      awake: () =>
        new Promise((resolve) => setTimeout(resolve, 9_000, json(me))),
    })
    host.isAwake = true
    const query = askMe()
    await pass(8_900)
    expect(phase.current).toBeNull()
    await pass(200)
    expect((await query).data).toEqual(me)
    query.unsubscribe()
  })
})

describe("a change", () => {
  it("goes out at once while the server has just spoken", async () => {
    const { host, requests } = hostWith({ asleep: never })
    host.isAwake = true
    await leaveShow()
    expect(requests).toHaveLength(1)
  })

  it("waits, after a long silence, until the server is there, and goes out once", async () => {
    const held = renderHook(() => useHeldChanges()).result
    const { host, asked } = hostWith({ asleep: () => hostPage(502) })
    await pass(11 * MINUTE)
    const change = leaveShow()
    await pass(MINUTE)
    expect(asked("DELETE http://localhost:3000/api/spaces/s/members/m")).toBe(0)
    expect(held.current).toBe(1)
    host.isAwake = true
    await pass(3_100)
    expect((await change).error).toBeUndefined()
    expect(asked("DELETE http://localhost:3000/api/spaces/s/members/m")).toBe(1)
    expect(held.current).toBe(0)
  })

  it("asks the browser to ask before the page closes on it", async () => {
    const leaves = () => {
      const event = new Event("beforeunload", { cancelable: true })
      window.dispatchEvent(event)
      return !event.defaultPrevented
    }
    const { host } = hostWith({ asleep: () => hostPage(502) })
    expect(leaves()).toBe(true)
    await pass(11 * MINUTE)
    const change = leaveShow()
    await pass(5_000)
    expect(leaves()).toBe(false)
    host.isAwake = true
    await pass(3_100)
    await change
    expect(leaves()).toBe(true)
  })

  it("is not sent again when a proxy answers: it may be saved", async () => {
    const { requests } = hostWith({ asleep: () => hostPage(502) })
    const change = leaveShow()
    await pass(MINUTE)
    expect((await change).error).toMatchObject({ offline: false })
    expect(requests.filter(({ method }) => method === "DELETE")).toHaveLength(1)
  })

  const refusal = (reason: string, more: object) =>
    json({ status: 503, code: "unavailable", reason, ...more }, 503)
  /** How often it went out, when the server refuses `times` times. */
  async function sent(times: number, reason: string, more: object) {
    let left = times
    const { host, requests } = hostWith({
      asleep: never,
      awake: () => (left-- > 0 ? refusal(reason, more) : json(null)),
    })
    host.isAwake = true
    const change = leaveShow()
    await pass(2 * MINUTE)
    const { error } = await change
    return {
      times: requests.filter(({ method }) => method === "DELETE").length,
      isSaved: error === undefined,
    }
  }

  it("is sent again when our server says that nothing of it is saved", async () => {
    expect(await sent(2, "server-waking", { saved: "no" })).toEqual({
      times: 3,
      isSaved: true,
    })
    const away = { saved: "no", values: { maybeSaved: false } }
    expect(await sent(2, "database-away", away)).toEqual({
      times: 3,
      isSaved: true,
    })
  })

  it("is given back after half a minute without a database", async () => {
    const away = { saved: "no", values: { maybeSaved: false } }
    const { times, isSaved } = await sent(99, "database-away", away)
    expect(isSaved).toBe(false)
    expect(times).toBeLessThanOrEqual(12)
  })

  it("is not sent again when it may be saved, or when there is no room for days", async () => {
    const maybe = { saved: "unknown", values: { maybeSaved: true } }
    expect((await sent(1, "database-away", maybe)).times).toBe(1)
    expect((await sent(1, "database-full", { saved: "no" })).times).toBe(1)
  })

  it("that outlives the page goes out when the page closes, also while it waits", async () => {
    const { asked } = hostWith({ asleep: never })
    await pass(11 * MINUTE)
    void store.dispatch(
      availabilityApi.endpoints.changeFreeTime.initiate({
        wid: "w",
        memberId: "m",
        body: { add: [], remove: [] },
      })
    )
    await pass(5_000)
    expect(asked("/availability/changes")).toBe(0)
    window.dispatchEvent(new Event("pagehide"))
    await pass(0)
    expect(asked("/availability/changes")).toBe(1)
    window.dispatchEvent(new Event("pageshow"))
    heard()
  })
})
