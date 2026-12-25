import { describe, expect, it } from "vitest"

import type { WireEvent } from "@/contracts/api"
import { RESYNC_TAGS, TAG_TYPES, tagsFor } from "@/app/api/tags"

const WS = "0197a1b2-0000-7000-8000-000000000001"
const SPACE = "0197a1b2-0000-7000-8000-000000000002"
const ME = "0197a1b2-0000-7000-8000-000000000003"

function event(
  entity: WireEvent["entity"],
  extra: Partial<WireEvent> = {}
): WireEvent {
  return {
    v: 1,
    id: "e-1",
    at: "2026-12-03T12:00:00.000Z",
    entity,
    action: "changed",
    workspaceId: WS,
    ...extra,
  }
}

/** What the event asks for besides the club pages. */
const CLUB_PAGES = ["ClubOverview", "ClubStats", "ClubHistory"]
const pageTags = (e: WireEvent) =>
  tagsFor(e, ME).filter((tag) => !CLUB_PAGES.includes(tag as string))

describe("tagsFor", () => {
  it("refreshes the club's numbers with every event, its history only when it can have a new entry", () => {
    const clubPages = (entity: WireEvent["entity"]) =>
      tagsFor(event(entity), ME).filter((tag) =>
        CLUB_PAGES.includes(tag as string)
      )
    for (const entity of ["songs", "rehearsals", "availability"] as const)
      expect(clubPages(entity)).toEqual(["ClubOverview", "ClubStats"])
    for (const entity of [
      "workspace",
      "members",
      "spaces",
      "join-requests",
      "pictures",
    ] as const)
      expect(clubPages(entity)).toEqual(CLUB_PAGES)
  })

  it("asks again who I am when a show is gone", () => {
    expect(pageTags(event("spaces", { action: "deleted" }))).toContain("Me")
  })

  it("maps workspace and member events to club tags", () => {
    expect(pageTags(event("workspace"))).toEqual([
      "Workspace",
      "Me",
      "Ai",
      "Gear",
      "Backstage",
      "Home",
    ])
    expect(pageTags(event("members"))).toEqual([
      "Members",
      "Me",
      "SpaceMembers",
      "JoinRequests",
      "Gear",
    ])
    expect(pageTags(event("join-requests"))).toEqual(["JoinRequests"])
  })

  it("maps space-scoped events to per-show tags", () => {
    expect(pageTags(event("spaces", { spaceId: SPACE }))).toEqual([
      "SpaceList",
      "Home",
      "Members",
      "Me",
      { type: "Space", id: SPACE },
      { type: "Gear", id: SPACE },
      "Backstage",
    ])
    expect(pageTags(event("space-members", { spaceId: SPACE }))).toEqual([
      "SpaceList",
      "Home",
      "Members",
      { type: "SpaceMembers", id: SPACE },
      { type: "Space", id: SPACE },
      { type: "SpaceAvailability", id: SPACE },
      { type: "Rehearsals", id: SPACE },
      { type: "RehearsalPolls", id: SPACE },
      { type: "Gear", id: SPACE },
      { type: "Backstage", id: SPACE },
    ])
    expect(pageTags(event("songs", { spaceId: SPACE }))).toEqual([
      "SpaceList",
      "Home",
      { type: "Songs", id: SPACE },
      { type: "Rehearsals", id: SPACE },
      { type: "RehearsalPolls", id: SPACE },
      { type: "Gear", id: SPACE },
      "SpaceAvailability",
    ])
    expect(pageTags(event("lineup", { spaceId: SPACE }))).toEqual([
      "SpaceList",
      "Home",
      { type: "Space", id: SPACE },
      { type: "RehearsalPolls", id: SPACE },
      { type: "Gear", id: SPACE },
    ])
    expect(pageTags(event("gear", { spaceId: SPACE }))).toEqual([
      "Home",
      { type: "Gear", id: SPACE },
    ])
    expect(pageTags(event("rehearsals", { spaceId: SPACE }))).toEqual([
      "Home",
      { type: "Rehearsals", id: SPACE },
      "RehearsalPolls",
      "SpaceAvailability",
    ])
    expect(pageTags(event("rehearsal-polls", { spaceId: SPACE }))).toEqual([
      "Home",
      { type: "RehearsalPolls", id: SPACE },
    ])
    expect(pageTags(event("pictures", { spaceId: SPACE }))).toEqual([
      { type: "Pictures", id: SPACE },
    ])
  })

  it("asks only for where the sorting stands while people sort pictures", () => {
    expect(tagsFor(event("sorting", { spaceId: SPACE }), ME)).toEqual([
      { type: "PictureSort", id: SPACE },
    ])
  })

  it("asks for Home and the list of the show when there are backstage pictures, and for no number of the club", () => {
    expect(tagsFor(event("backstage", { spaceId: SPACE }), ME)).toEqual([
      "Home",
      { type: "Backstage", id: SPACE },
    ])
  })

  it("asks for nothing when a newer server says something this page does not know", () => {
    expect(pageTags(event("unheard-of" as WireEvent["entity"]))).toEqual([])
  })

  it("falls back to Home when a space-scoped event has no spaceId", () => {
    expect(pageTags(event("songs"))).toEqual(["Home"])
    expect(pageTags(event("lineup"))).toEqual(["Home"])
    expect(pageTags(event("rehearsals"))).toEqual(["Home"])
  })

  it("refreshes my availability only when my own slots changed", () => {
    expect(pageTags(event("availability", { ids: [ME] }))).toEqual([
      "SpaceAvailability",
      "MyAvailability",
      "Home",
    ])
    expect(pageTags(event("availability", { ids: ["someone-else"] }))).toEqual([
      "SpaceAvailability",
    ])
  })
})

describe("RESYNC_TAGS", () => {
  it("covers everything other people can change", () => {
    const own = ["JoinPreview", "CalendarLink", "AiConversation"]
    expect(RESYNC_TAGS).toEqual(TAG_TYPES.filter((tag) => !own.includes(tag)))
  })
})
