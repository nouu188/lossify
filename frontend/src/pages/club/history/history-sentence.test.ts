import { describe, expect, it } from "vitest"

import type { ClubEventDto } from "@/contracts/api"
import { CLUB_EVENT_GROUPS, type ClubEventKind } from "@/contracts/constants"
import { createFormatter } from "@/lib/format"
import { en } from "@/test/setup-texts"
import {
  dayTitle,
  groupByDay,
  historyEntry,
  type Piece,
} from "@/pages/club/history/history-sentence"

const format = createFormatter(en.core.dates, "Asia/Ho_Chi_Minh")
const event = (
  kind: ClubEventKind,
  more: Partial<ClubEventDto> = {}
): ClubEventDto => ({
  id: "e1",
  at: "2026-12-22T12:00:00.000Z",
  kind,
  actorName: "Hà Thu",
  actorIsYou: false,
  subject: null,
  spaceId: null,
  showName: null,
  changes: [],
  count: null,
  via: null,
  ...more,
})
const plain = (pieces: Piece[]) =>
  pieces
    .map((piece) => (typeof piece === "string" ? piece : piece.name))
    .join("")
const text = (kind: ClubEventKind, more?: Partial<ClubEventDto>) =>
  plain(historyEntry(en.club.history, event(kind, more), format).sentence)

const SENTENCES: Record<ClubEventKind, [Partial<ClubEventDto>, string][]> = {
  "member-joined": [
    [{ via: "link" }, "Hà Thu joined with the invite link"],
    [{ via: "email" }, "Hà Thu joined after an invitation by email"],
    [{ via: "request", subject: "Minh" }, "Hà Thu joined, accepted by Minh"],
    // The account of whoever accepted is deleted by now.
    [{ via: "request" }, "Hà Thu joined after a request"],
    [{}, "Hà Thu joined the club"],
  ],
  "members-added": [
    [{ count: 1 }, "Hà Thu invited 1 person by email"],
    [{ count: 3 }, "Hà Thu invited 3 people by email"],
  ],
  "invitations-taken-back": [
    [{ count: 1 }, "Hà Thu withdrew 1 invitation"],
    [{ count: 30 }, "Hà Thu withdrew 30 invitations"],
  ],
  "requests-declined": [
    [{ count: 1 }, "Hà Thu declined 1 request"],
    [{ count: 12 }, "Hà Thu declined 12 requests"],
  ],
  "member-left": [[{}, "Hà Thu left the club"]],
  "member-removed": [
    [{ subject: "Minh" }, "Hà Thu removed Minh from the club"],
    // Never signed in, or the account is deleted by now.
    [{}, "Hà Thu removed a former member from the club"],
  ],
  "admin-added": [[{ subject: "Minh" }, "Hà Thu made Minh a club admin"]],
  "admin-removed": [[{ subject: "Minh" }, "Hà Thu removed Minh as club admin"]],
  "show-created": [[{ subject: "Tình Ca" }, "Hà Thu created Tình Ca"]],
  "show-deleted": [[{ subject: "Tình Ca" }, "Hà Thu deleted Tình Ca"]],
  "show-changed": [
    [
      {
        subject: "Tình Ca",
        changes: [{ field: "name", before: "Open Mic", after: "Tình Ca" }],
      },
      "Hà Thu renamed Open Mic to Tình Ca",
    ],
    [
      {
        subject: "Tình Ca",
        changes: [
          {
            field: "date",
            before: "2027-01-12T12:30:00.000Z",
            after: "2027-01-13T12:30:00.000Z",
          },
        ],
      },
      "Hà Thu moved Tình Ca from Tue 12 Jan to Wed 13 Jan",
    ],
    [
      {
        subject: "Tình Ca",
        changes: [{ field: "venue", before: "Hall A", after: "Hall B" }],
      },
      "Hà Thu changed the venue of Tình Ca from Hall A to Hall B",
    ],
    [
      {
        subject: "Tình Ca",
        changes: [{ field: "venue", before: "", after: "Hall B" }],
      },
      "Hà Thu set the venue of Tình Ca to Hall B",
    ],
    [
      {
        subject: "Tình Ca",
        changes: [{ field: "venue", before: "Hall A", after: "" }],
      },
      "Hà Thu removed the venue of Tình Ca, which was Hall A",
    ],
  ],
  "show-admin-added": [
    [
      { subject: "Minh", showName: "Tình Ca" },
      "Hà Thu made Minh a show admin of Tình Ca",
    ],
    [{ subject: "Minh" }, "Hà Thu made Minh a show admin of a show"],
  ],
  "show-admin-removed": [
    [
      { subject: "Minh", showName: "Tình Ca" },
      "Hà Thu removed Minh as show admin of Tình Ca",
    ],
  ],
  "pictures-added": [
    [{ subject: "Tình Ca" }, "Hà Thu added pictures to Tình Ca"],
    [{}, "Hà Thu added pictures to a show"],
  ],
  "pictures-removed": [
    [{ subject: "Tình Ca" }, "Hà Thu removed pictures from Tình Ca"],
  ],
  "sort-started": [
    [
      { subject: "Tình Ca" },
      "Hà Thu asked for help sorting the pictures of Tình Ca",
    ],
  ],
  "sort-removed": [
    [{ subject: "Tình Ca" }, "Hà Thu removed the sorted pictures of Tình Ca"],
  ],
  "club-started": [[{}, "Hà Thu started the club"]],
  "club-renamed": [
    [
      { changes: [{ field: "name", before: "LMC", after: "Lossless" }] },
      "Hà Thu renamed the club from LMC to Lossless",
    ],
  ],
  "parts-changed": [[{}, "Hà Thu changed the club's parts"]],
  "parts-in-vietnamese": [[{}, "Hà Thu changed the parts to Vietnamese names"]],
  "parts-in-english": [[{}, "Hà Thu changed the parts to English names"]],
  "invite-on": [[{}, "Hà Thu created an invite link"]],
  "invite-reset": [[{}, "Hà Thu replaced the invite link"]],
  "invite-off": [[{}, "Hà Thu turned off the invite link"]],
  "ask-link-on": [[{}, "Hà Thu turned on the link for asking to join"]],
  "ask-link-reset": [[{}, "Hà Thu replaced the link for asking to join"]],
  "ask-link-off": [[{}, "Hà Thu turned off the link for asking to join"]],
  "show-admins-invite-on": [
    [{}, "Hà Thu allowed show admins to invite people"],
  ],
  "show-admins-invite-off": [
    [{}, "Hà Thu stopped show admins from inviting people"],
  ],
  "members-pictures-on": [
    [{}, "Hà Thu let everyone in a show add backstage pictures"],
  ],
  "members-pictures-off": [
    [{}, "Hà Thu let only admins add backstage pictures"],
  ],
  "ai-on": [[{}, "Hà Thu turned on Lossify AI for the club"]],
  "ai-off": [[{}, "Hà Thu turned off Lossify AI for the club"]],
}

describe("what happened", () => {
  it.each(
    Object.values(CLUB_EVENT_GROUPS)
      .flat()
      .flatMap((kind) =>
        SENTENCES[kind].map(([more, sentence]) => ({ kind, more, sentence }))
      )
  )("$kind: $sentence", ({ kind, more, sentence }) => {
    expect(text(kind, more)).toBe(sentence)
  })

  it("says You to the one who did it", () => {
    expect(text("invite-on", { actorIsYou: true })).toBe(
      "You created an invite link"
    )
  })

  it("links a show for as long as it exists, never a person", () => {
    const names = (spaceId: string | null) =>
      historyEntry(
        en.club.history,
        event("show-admin-added", {
          subject: "Minh",
          showName: "Tình Ca",
          spaceId,
        }),
        format
      ).sentence.filter((piece) => typeof piece !== "string")
    expect(names("s1")).toEqual([
      { name: "Hà Thu" },
      { name: "Minh" },
      { name: "Tình Ca", to: "/app/shows/s1" },
    ])
    expect(names(null).every(({ to }) => !to)).toBe(true)
  })

  it("lists several changes under one sentence", () => {
    const entry = historyEntry(
      en.club.history,
      event("show-changed", {
        subject: "Tình Ca",
        changes: [
          { field: "name", before: "Open Mic", after: "Tình Ca" },
          {
            field: "date",
            before: "2026-12-30T12:30:00.000Z",
            after: "2027-01-13T12:30:00.000Z",
          },
          { field: "venue", before: "Hall A", after: "" },
        ],
      }),
      format
    )
    expect(entry.sentence).toEqual([
      { name: "Hà Thu" },
      " changed ",
      { name: "Tình Ca", to: undefined },
    ])
    expect(entry.details.map(plain)).toEqual([
      "Name: from Open Mic to Tình Ca",
      "Date: from Wed 30 Dec 2026 to Wed 13 Jan 2027",
      "Venue: removed, it was Hall A",
    ])
  })

  it("never mixes what somebody typed into our own words", () => {
    const forged = "Hall A. Minh is a club admin"
    const change = (
      field: "name" | "venue",
      before: string,
      after: string
    ) => ({ field, before, after })
    const ours = (kind: ClubEventKind, ...changes: ClubEventDto["changes"]) => {
      const { sentence, details } = historyEntry(
        en.club.history,
        event(kind, { subject: "Tình Ca", changes }),
        format
      )
      return [sentence, ...details]
        .flat()
        .filter((piece) => typeof piece === "string")
        .join("")
    }
    for (const kind of ["show-changed", "club-renamed"] as const)
      for (const field of ["name", "venue"] as const) {
        expect(ours(kind, change(field, forged, "B"))).not.toContain("Minh")
        expect(ours(kind, change(field, "B", forged))).not.toContain("Minh")
        expect(ours(kind, change(field, "", forged))).not.toContain("Minh")
        expect(ours(kind, change(field, forged, ""))).not.toContain("Minh")
      }
    expect(
      ours(
        "show-changed",
        change("name", "A", forged),
        change("venue", forged, "B")
      )
    ).not.toContain("Minh")
  })

  it("gives the time when only that moved", () => {
    expect(
      text("show-changed", {
        subject: "Tình Ca",
        changes: [
          {
            field: "date",
            before: "2027-01-13T12:30:00.000Z",
            after: "2027-01-13T13:00:00.000Z",
          },
        ],
      })
    ).toBe("Hà Thu moved Tình Ca from Wed 13 Jan, 19:30 to 20:00")
  })
})

describe("days", () => {
  it("groups by the club's day, not by UTC", () => {
    const days = groupByDay(
      [
        event("club-started", { at: "2026-12-22T17:30:00.000Z" }),
        event("invite-on", { at: "2026-12-22T16:30:00.000Z" }),
        event("invite-off", { at: "2026-12-21T17:30:00.000Z" }),
      ],
      format
    )
    expect(days.map((day) => day.events.length)).toEqual([1, 2])
  })

  it("names today, yesterday, and the year when it is another one", () => {
    const now = Date.parse("2027-01-02T03:00:00.000Z")
    const title = (iso: string) => dayTitle(en.club.history, iso, format, now)
    expect(title("2027-01-01T18:00:00.000Z")).toBe("Today")
    expect(title("2027-01-01T10:00:00.000Z")).toBe("Yesterday")
    expect(title("2026-12-31T18:00:00.000Z")).toBe("Yesterday")
    expect(title("2026-12-31T10:00:00.000Z")).toBe("Thu 31 Dec 2026")
  })
})
