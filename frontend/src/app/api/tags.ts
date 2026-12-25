import type { WireEvent } from "@/contracts/api"

/** RTK Query tag types. */
export const TAG_TYPES = [
  "Me",
  "Workspace",
  "Members",
  "JoinRequests",
  "SpaceList",
  "Space",
  "SpaceMembers",
  "Songs",
  "Rehearsals",
  "Gear",
  "Pictures",
  "SpaceAvailability",
  "MyAvailability",
  "Home",
  "JoinPreview",
  "CalendarLink",
  "Ai",
  "AiConversation",
  "ClubOverview",
  "ClubStats",
  "ClubHistory",
] as const
export type TagType = (typeof TAG_TYPES)[number]
export type InvalidateTag = TagType | { type: TagType; id: string }

/**
 * Used on every `hello`: only queries that are currently subscribed refetch (RTK semantics).
 * Left out: what only the caller changes, and only from this device.
 */
export const RESYNC_TAGS: InvalidateTag[] = TAG_TYPES.filter(
  (t) => t !== "JoinPreview" && t !== "CalendarLink" && t !== "AiConversation"
)

/** The numbers of the club's overview and charts follow from everything, its history only from these. */
const IN_HISTORY: WireEvent["entity"][] = [
  "workspace",
  "members",
  "spaces",
  "space-members",
  "join-requests",
  "pictures",
]

/** A lot to count, and nobody waits for them: they load again every few seconds, however much happens. */
export const SLOW_TAGS: ReadonlySet<InvalidateTag> = new Set([
  "ClubOverview",
  "ClubStats",
  "ClubHistory",
])

export function tagsFor(e: WireEvent, myMemberId: string): InvalidateTag[] {
  return [
    ...tagsOf(e, myMemberId),
    "ClubOverview",
    "ClubStats",
    ...(IN_HISTORY.includes(e.entity) ? ["ClubHistory" as const] : []),
  ]
}

function tagsOf(e: WireEvent, myMemberId: string): InvalidateTag[] {
  const s = e.spaceId
  switch (e.entity) {
    // Gear of every show: its instruments stand in the order of the club's parts.
    case "workspace":
      return ["Workspace", "Me", "Ai", "Gear"]
    // JoinRequests: whoever joins another way asks no more, and a name can be in the club now.
    case "members":
      return ["Members", "Me", "SpaceMembers", "JoinRequests", "Gear"]
    case "join-requests":
      return ["JoinRequests"]
    // Me: the day of a show decides how long its admins may invite people and see the member list.
    case "spaces":
      return [
        "SpaceList",
        "Home",
        "Members",
        "Me",
        // Another day or venue: answers, ticks and "already there" were for the old one.
        ...(s
          ? [
              { type: "Space" as const, id: s },
              { type: "Gear" as const, id: s },
            ]
          : []),
      ]
    case "space-members":
      return s
        ? [
            "SpaceList",
            "Home",
            "Members",
            { type: "SpaceMembers", id: s },
            { type: "Space", id: s },
            { type: "SpaceAvailability", id: s },
            // Called lists (fullCast) and copied chat text depend on who is in the show.
            { type: "Rehearsals", id: s },
            { type: "Gear", id: s },
          ]
        : ["SpaceList", "Home", "Members"]
    // SpaceAvailability of every show: it says when another show needs somebody.
    case "songs":
      return s
        ? [
            "SpaceList",
            "Home",
            { type: "Songs", id: s },
            { type: "Rehearsals", id: s },
            { type: "Gear", id: s },
            "SpaceAvailability",
          ]
        : ["Home"]
    case "lineup":
      return s
        ? [
            "SpaceList",
            "Home",
            { type: "Space", id: s },
            { type: "Gear", id: s },
          ]
        : ["Home"]
    case "gear":
      return s ? ["Home", { type: "Gear", id: s }] : ["Home"]
    case "rehearsals":
      return s
        ? ["Home", { type: "Rehearsals", id: s }, "SpaceAvailability"]
        : ["Home"]
    case "availability":
      return e.ids?.includes(myMemberId)
        ? ["SpaceAvailability", "MyAvailability", "Home"]
        : ["SpaceAvailability"]
    case "pictures":
      return s ? [{ type: "Pictures", id: s }] : []
    // The server is newer than this page. A kind that was forgotten above does not compile.
    default:
      void (e.entity satisfies never)
      return []
  }
}
