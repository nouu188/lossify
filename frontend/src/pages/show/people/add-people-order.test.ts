import { describe, expect, it } from "vitest"

import type { SpaceSummaryDto } from "@/contracts/api"
import {
  asName,
  groupAddCandidates,
  latestOthers,
  missingParts,
} from "@/pages/show/people/add-people-order"

const m = (
  name: string,
  status: "invited" | "active" = "active",
  capabilities: string[] = []
) => ({ name, status, capabilities })
const names = (list: { name: string }[]) => list.map((x) => x.name)

describe("missingParts", () => {
  it("lists each part nobody is on once", () => {
    const part = (name: string, ...memberIds: string[]) => ({
      id: name,
      name,
      memberIds,
    })
    const songs = [
      { parts: [part("Drums"), part("Vocals", "an")] },
      { parts: [part("drums"), part("Bass")] },
    ]
    expect(missingParts(songs).map((p) => p.toLowerCase())).toEqual([
      "drums",
      "bass",
    ])
  })
})

describe("groupAddCandidates", () => {
  it("sorts signed-in people by name", () => {
    expect(
      names(groupAddCandidates([m("Tam Lê"), m("An Nguyễn"), m("Minh")]).others)
    ).toEqual(["An Nguyễn", "Minh", "Tam Lê"])
  })

  it("keeps invited people apart, even when their name sorts first", () => {
    const groups = groupAddCandidates([
      m("aaa.invitee", "invited"),
      m("Zoe"),
      m("Bao"),
      m("Bình.invite", "invited"),
    ])
    expect(names(groups.others)).toEqual(["Bao", "Zoe"])
    expect(names(groups.invited)).toEqual(["aaa.invitee", "Bình.invite"])
  })

  it("puts people who can play a missing part in front", () => {
    const groups = groupAddCandidates(
      [
        m("An", "active", ["Vocals"]),
        m("Nam", "active", ["Guitar"]),
        m("Tú", "active", ["Drums"]),
      ],
      ["Electric guitar", "Drums"]
    )
    expect(names(groups.needed)).toEqual(["Nam", "Tú"])
    expect(names(groups.others)).toEqual(["An"])
  })

  it("puts who joined today first, but not who is only invited", () => {
    const groups = groupAddCandidates(
      [
        m("An", "active", ["Drums"]),
        m("Khoa", "active", ["Drums"]),
        m("khoa.tran", "invited"),
      ],
      ["Drums"],
      ({ name }) => name.toLowerCase().startsWith("khoa")
    )
    expect(names(groups.newcomers)).toEqual(["Khoa"])
    expect(names(groups.needed)).toEqual(["An"])
    expect(names(groups.invited)).toEqual(["khoa.tran"])
  })
})

describe("latestOthers", () => {
  it("takes the three latest shows with somebody in them", () => {
    const show = (id: string, eventAt: string, memberCount = 5) =>
      ({ id, eventAt, memberCount }) as SpaceSummaryDto
    const shows = [
      show("old", "2025-01-01T00:00:00.000Z"),
      show("this", "2027-01-01T00:00:00.000Z"),
      show("spring", "2026-04-01T00:00:00.000Z"),
      show("empty", "2026-12-01T00:00:00.000Z", 0),
      show("autumn", "2026-10-01T00:00:00.000Z"),
      show("summer", "2026-07-01T00:00:00.000Z"),
    ]
    expect(latestOthers(shows, "this").map((s) => s.id)).toEqual([
      "autumn",
      "summer",
      "spring",
    ])
  })
})

describe("asName", () => {
  it("writes what was typed as a name", () => {
    expect(asName("  khoa  đỗ ")).toBe("Khoa Đỗ")
    expect(asName("McKay")).toBe("McKay")
  })
})
