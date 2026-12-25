import { afterEach, beforeEach, expect, it, vi } from "vitest"

import type {} from "../src/app/api/early-response.ts"
import { loadFirstScreen } from "./first-screen.ts"

const SHOW: Parameters<typeof loadFirstScreen>[0] = [
  [
    "^/app/shows/([^/]+)",
    ["/assets/show.js"],
    [
      "/api/me",
      "/api/spaces/$1",
      "/api/workspaces/$club",
      "/api/workspaces/$club/members/$member/availability?$today",
      "/api/spaces/$1/availability?$monday",
      "/api/workspaces/$club/members/$member/availability?$weeks",
      "/api/workspaces/$clubOfAdmin/join-requests",
      "/api/spaces/$managed/gear",
    ],
    ["show"],
  ],
]
const TEXTS = {
  vi: { core: ["/assets/core.js"], show: ["/assets/words.js"] },
}
const ME = {
  memberships: [
    {
      workspaceId: "old",
      role: "admin",
      managesShows: true,
      memberId: "m1",
      timezone: "Europe/Berlin",
    },
    {
      workspaceId: "club",
      role: "member",
      managesShows: false,
      memberId: "m2",
      timezone: "Asia/Ho_Chi_Minh",
    },
  ],
}

const asked = () =>
  vi.mocked(fetch).mock.calls.map(([address]) => address as string)
const open = async (me: unknown) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json(me)))
  )
  loadFirstScreen(SHOW, TEXTS, 62)
  const atOnce = asked()
  await vi.waitFor(async () => {
    await window.__early!["/api/me"].then((response) => response.clone().text())
  })
  return { atOnce, later: asked().slice(atOnce.length) }
}

beforeEach(() => {
  vi.setSystemTime("2026-12-25T18:00:00Z")
  document.documentElement.lang = "vi"
  window.history.replaceState(null, "", "/app/shows/s1/people")
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.head.replaceChildren()
  delete window.__early
})

it("asks for the files of the page and the texts of the language in use", async () => {
  await open(ME)
  const files = [...document.head.querySelectorAll("link")]
  expect(files.map((link) => link.getAttribute("href"))).toEqual([
    "/assets/show.js",
    "/assets/core.js",
    "/assets/words.js",
  ])
})

it("asks for the rest as soon as it knows who is reading", async () => {
  const { atOnce, later } = await open(ME)
  expect(atOnce).toEqual(["/api/me", "/api/spaces/s1"])
  // The last club, as in use-session.ts. It is past midnight there, on a Saturday.
  expect(later).toEqual([
    "/api/workspaces/club",
    "/api/workspaces/club/members/m2/availability?from=2026-12-25T17%3A00%3A00.000Z&to=2027-02-25T17%3A00%3A00.000Z",
    "/api/spaces/s1/availability?from=2026-12-20T17%3A00%3A00.000Z&to=2027-02-20T17%3A00%3A00.000Z",
    "/api/workspaces/club/members/m2/availability?from=2026-11-22T17%3A00%3A00.000Z&to=2027-01-17T17%3A00%3A00.000Z",
  ])
})

it("does not wait for that where the device remembers the club", async () => {
  localStorage.setItem(
    "Lossify.prefs.v1",
    JSON.stringify({ activeWorkspaceId: "old" })
  )
  const { atOnce, later } = await open(ME)
  expect(atOnce).toContain("/api/workspaces/old")
  expect(later[0]).toBe(
    "/api/workspaces/old/members/m1/availability?from=2026-12-24T23%3A00%3A00.000Z&to=2027-02-24T23%3A00%3A00.000Z"
  )
  expect(asked()).not.toContain("/api/workspaces/club")
  // Only an admin may read them.
  expect(later).toContain("/api/workspaces/old/join-requests")
  expect(later).toContain("/api/spaces/s1/gear")
})

it("asks for nothing else when nobody is signed in", async () => {
  const { later } = await open({ code: "auth/required" })
  expect(later).toEqual([])
})
