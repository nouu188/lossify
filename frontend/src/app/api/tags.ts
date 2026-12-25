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
  "RehearsalPolls",
  "Gear",
  "Pictures",
  "PictureSort",
  "SpaceAvailability",
  "MyAvailability",
  "Home",
  "Backstage",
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
  // Comes every few seconds while people sort pictures, and no number of the club follows from it.
  if (e.entity === "sorting") return tagsOf(e, myMemberId)
  // No number of the club follows from these pictures.
  if (e.entity === "backstage") return tagsOf(e, myMemberId)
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
    // Backstage and Home: the club decides who may add pictures.
    case "workspace":
      return ["Workspace", "Me", "Ai", "Gear", "Backstage", "Home"]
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
        // Every show: the pictures of an earlier one at the same place are in the list of the next one.
        "Backstage",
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
            { type: "RehearsalPolls", id: s },
            { type: "Gear", id: s },
            { type: "Backstage", id: s },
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
            { type: "RehearsalPolls", id: s },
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
            { type: "RehearsalPolls", id: s },
            { type: "Gear", id: s },
          ]
        : ["Home"]
    case "gear":
      return s ? ["Home", { type: "Gear", id: s }] : ["Home"]
    // RehearsalPolls of every show: each time says whether the reader has another rehearsal then.
    case "rehearsals":
      return s
        ? [
            "Home",
            { type: "Rehearsals", id: s },
            "RehearsalPolls",
            "SpaceAvailability",
          ]
        : ["Home"]
    case "rehearsal-polls":
      return s ? ["Home", { type: "RehearsalPolls", id: s }] : ["Home"]
    case "availability":
      return e.ids?.includes(myMemberId)
        ? ["SpaceAvailability", "MyAvailability", "Home"]
        : ["SpaceAvailability"]
    case "backstage":
      return s ? ["Home", { type: "Backstage", id: s }] : ["Home"]
    case "pictures":
      return s ? [{ type: "Pictures", id: s }] : []
    case "sorting":
      return s ? [{ type: "PictureSort", id: s }] : []
    // The server is newer than this page. A kind that was forgotten above does not compile.
    default:
      void (e.entity satisfies never)
      return []
  }
}
