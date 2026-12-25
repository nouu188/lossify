import { afterEach, describe, expect, it, vi } from "vitest"

import { cameraWay } from "@/features/backstage/camera-way"
import { rowLine } from "@/features/backstage/row-line"
import { newOnes, withSeen } from "@/features/backstage/seen"
import { scaleTo } from "@/features/backstage/small-picture"
import { fileOf, nameOfFile } from "@/features/backstage/take"
import type { BackstagePicture } from "@/features/backstage/use-backstage"
import { stubApi } from "@/test/api"

describe("which camera", () => {
  const phone = { touchPoints: 5, isMouse: false }
  it.each([
    ["Android", "Mozilla/5.0 (Linux; Android 15; Pixel 8)", phone, "finder"],
    ["iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1)", phone, "phone"],
    ["iPad", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", phone, "phone"],
    [
      "Mac",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)",
      { touchPoints: 0, isMouse: true },
      "files",
    ],
    [
      "a laptop that can be touched",
      "Mozilla/5.0 (Windows NT 10.0; Win64)",
      { touchPoints: 10, isMouse: true },
      "files",
    ],
    [
      "inside Messenger",
      "Mozilla/5.0 (Linux; Android 15) [FB_IAB/Orca-Android;FBAV/480]",
      phone,
      "none",
    ],
  ])("%s", (_name, ua, device, way) =>
    expect(cameraWay({ ua, ...device })).toBe(way)
  )
})

describe("the line of the row", () => {
  const none = {
    stuck: 0,
    waiting: 0,
    hasKeptWaiting: false,
    isFullDay: false,
    wantsStage: false,
    fresh: 0,
    all: 0,
  }
  it("says the most urgent thing, and leads to what it says", () => {
    const all = {
      stuck: 1,
      waiting: 2,
      hasKeptWaiting: false,
      isFullDay: false,
      wantsStage: true,
      fresh: 3,
      all: 9,
    }
    expect(rowLine(all)).toMatchObject({
      is: "stuck",
      count: 1,
      opens: "stuck",
    })
    expect(rowLine({ ...all, stuck: 0 })).toMatchObject({ is: "waiting" })
    expect(rowLine({ ...all, stuck: 0, isFullDay: true })).toMatchObject({
      is: "tomorrow",
      count: 2,
    })
    expect(rowLine({ ...all, stuck: 0, waiting: 0 }).is).toBe("hint")
    expect(rowLine({ ...none, fresh: 3, all: 9 })).toMatchObject({
      is: "fresh",
      count: 3,
      opens: "fresh",
    })
    expect(rowLine({ ...none, all: 9 })).toMatchObject({
      is: "count",
      count: 9,
      opens: "album",
    })
  })
  it("says who sees the pictures while there is none, and opens nothing", () => {
    expect(rowLine(none)).toMatchObject({ is: "whole", opens: null })
  })
})

describe("what is new", () => {
  const picture = (addedAt: string | null, isOwn = false) => ({
    addedAt,
    isOwn,
  })
  const now = Date.parse("2026-12-26T12:00:00Z")
  it("is what others added after the last look, in the order in which it came", () => {
    const late = picture("2026-12-26T11:00:00Z")
    const early = picture("2026-12-26T10:00:00Z")
    expect(
      newOnes(
        [
          late,
          picture("2026-12-26T11:30:00Z", true),
          picture(null),
          early,
          picture("2026-12-26T08:00:00Z"),
        ],
        "2026-12-26T09:00:00Z",
        now
      )
    ).toEqual([early, late])
  })
  it("before the first look is what came in the last day", () => {
    const today = picture("2026-12-25T13:00:00Z")
    expect(
      newOnes([picture("2026-12-25T11:00:00Z"), today], undefined, now)
    ).toEqual([today])
  })
  it("is remembered for twenty shows, and never goes back", () => {
    let seen = {}
    for (let i = 0; i < 25; i++) seen = withSeen(seen, `s${i}`, "2026-12-26")
    expect(Object.keys(seen)).toHaveLength(20)
    expect(seen).not.toHaveProperty("s4")
    seen = withSeen(seen, "s5", "2026-12-27")
    expect(Object.keys(seen).at(-1)).toBe("s5")
    expect(withSeen(seen, "s5", "2026-12-26")).toBe(seen)
  })
})

describe("a small picture", () => {
  it("has the short side of the plan, is never larger than it was, and a panorama is bounded by its length", () => {
    expect(scaleTo(3024, 4032, 1080, 2400)).toBeCloseTo(1080 / 3024)
    expect(scaleTo(640, 480, 1080, 2400)).toBe(1)
    expect(scaleTo(9000, 2000, 1080, 2400)).toBeCloseTo(2400 / 9000)
  })
})

it("names a file after the moment in the time zone of the club", () => {
  const taken = Date.parse("2026-12-26T11:42:00Z")
  expect(nameOfFile(taken, "Asia/Ho_Chi_Minh")).toBe(
    "hau-truong-2026-12-26-18-42.jpg"
  )
  expect(nameOfFile(taken, "Asia/Ho_Chi_Minh", 2)).toBe(
    "hau-truong-2026-12-26-18-42-2.jpg"
  )
})

describe("saving a picture", () => {
  afterEach(() => vi.unstubAllGlobals())
  const one = {
    takenAt: "2026-12-26T11:42:00Z",
    sharp: "/api/spaces/s/backstage/p",
    small: "/api/spaces/s/backstage/p/small",
  } as BackstagePicture
  const answer = (type: string, headers = {}) =>
    stubApi(
      () =>
        new Response("bytes", { headers: { "content-type": type, ...headers } })
    )

  it("takes what our server sends", async () => {
    answer("image/jpeg", { "x-trace-id": "t" })
    const file = await fileOf(one, "Asia/Ho_Chi_Minh")
    expect(file.name).toBe("hau-truong-2026-12-26-18-42.jpg")
    expect(file.size).toBe(5)
  })

  it("never saves the page of a host as a picture, even if it says 200", async () => {
    answer("text/html")
    await expect(fileOf(one, "Asia/Ho_Chi_Minh")).rejects.toThrow("Picture")
  })
})
