import { afterEach, describe, expect, it, vi } from "vitest"

import { createWorkspaceSchema } from "@/contracts/api"
import {
  allTimeZones,
  describeZone,
  deviceTimeZone,
  searchTimeZones,
} from "@/lib/time-zones"
import { en } from "@/test/setup-texts"

const zones = allTimeZones(en.core)
const find = (search: string) =>
  searchTimeZones(zones, search).map((option) => option.zone)

describe("time zones", () => {
  it("offers only zones the server takes, each once and under its present name", () => {
    expect(zones.length).toBeGreaterThan(300)
    expect(new Set(zones.map((option) => option.zone)).size).toBe(zones.length)
    for (const { zone } of zones)
      expect(
        createWorkspaceSchema.safeParse({ name: "Club", timezone: zone })
          .success,
        zone
      ).toBe(true)
    const names = zones.map((option) => option.zone)
    expect(names).toContain("Asia/Ho_Chi_Minh")
    expect(names).not.toContain("Asia/Saigon")
  })

  it("says city, country and offset", () => {
    expect(describeZone(en.core, "Asia/Ho_Chi_Minh")).toMatchObject({
      zone: "Asia/Ho_Chi_Minh",
      city: "Ho Chi Minh City",
      detail: "Vietnam time, GMT+7",
      offset: "GMT+7",
    })
    expect(describeZone(en.core, "America/New_York")).toMatchObject({
      city: "New York",
      detail: expect.stringMatching(/^Eastern Time, GMT-[45]$/),
    })
  })

  it.each([
    ["Hà Nội", "Asia/Ho_Chi_Minh"],
    ["ho chi minh", "Asia/Ho_Chi_Minh"],
    ["vietnam", "Asia/Ho_Chi_Minh"],
    ["south korea", "Asia/Seoul"],
    ["germany", "Europe/Berlin"],
    ["Nhật Bản", "Asia/Tokyo"],
    ["duc", "Europe/Berlin"],
    ["paris", "Europe/Paris"],
    ["new york", "America/New_York"],
  ])("finds %j first", (search, zone) => {
    expect(find(search)[0]).toBe(zone)
  })

  it("tells GMT+7 from GMT-7, and finds nothing for nonsense", () => {
    expect(find("gmt+7")).toContain("Asia/Bangkok")
    expect(find("gmt-7")).not.toContain("Asia/Bangkok")
    expect(find("qwertz")).toEqual([])
    expect(find("  ")).toHaveLength(zones.length)
  })
})

describe("deviceTimeZone", () => {
  afterEach(() => vi.restoreAllMocks())
  const deviceSays = (timeZone: string | undefined) =>
    vi
      .spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions")
      .mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions)

  it.each([
    ["Asia/Saigon", "Asia/Ho_Chi_Minh"],
    ["Asia/Tokyo", "Asia/Tokyo"],
    ["UTC", "UTC"],
    ["Etc/Unknown", "Asia/Ho_Chi_Minh"],
    [undefined, "Asia/Ho_Chi_Minh"],
  ])("a device that says %j is in %j", (says, zone) => {
    deviceSays(says)
    expect(deviceTimeZone()).toBe(zone)
  })

  it("takes Bangkok for Vietnam only when the person reads Vietnamese", () => {
    deviceSays("Asia/Bangkok")
    expect(deviceTimeZone()).toBe("Asia/Bangkok")
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en", "vi-VN"])
    expect(deviceTimeZone()).toBe("Asia/Ho_Chi_Minh")
  })
})
