import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import { day, month, number } from "@/texts/en/words"

/** The album "Backstage" and looking at its pictures. Grid, dock and full screen have their words in `pictures`. */
export const backstageAlbum = {
  /** For admins: what an earlier show at the same place has kept. */
  before: "Last time here",
  beforeOf: ({ show, pictures }: { show: string; pictures: string }) =>
    `${show}, ${pictures}`,

  ends: (d: Day) =>
    `Backstage pictures are deleted on ${d.day} ${month(d)}, except the ones that are kept.`,
  yours: "You can delete any picture you're in right away, in full screen.",
  /** Under the kept ones. */
  keptUntil: (d: Day) => `Kept pictures stay here until ${month(d)} ${d.year}.`,
  keptSafe: "Download the ones you need for longer.",

  /** Names the switch for screen readers. */
  which: "Which pictures",
  every: "All",
  kept: "Kept",
  empty: "No pictures yet",
  emptyWhy: "Pictures from rehearsals, sound check and backstage will be here.",
  /** Over a day. Any other day has only its date. */
  rehearsal: (d: Day) => `Rehearsal, ${day(d)}`,
  show: (d: Day) => `Show, ${day(d)}`,
  /** On the way of the browser, nothing opens. */
  zip: (n: number) =>
    n === 1 ? "Download the picture" : `Download all ${n} pictures`,
  zipped: "Downloading the pictures.",
  /** The large ones have to wait until the server may send more. */
  tookSmall:
    "This is the small version. The large one can be downloaded next month.",

  /** Over a picture: who took it, and when. */
  by: ({ who, time }: { who: string; time: string }) => `${who}, ${time}`,
  you: "You",
  /** Read out for the signs on a square. */
  waiting: "waiting to be sent",
  stuck: "couldn't be sent",
  placeNew: ({ at, all }: { at: number; all: number }): ReactNode =>
    `New: ${number(at)} of ${number(all)}`,
  tapNext: "Tap the picture to see the next one.",
  /** Leaves the new ones for the album. The other one is read out. */
  seeAll: "See all",
  seeAllSpoken: "See all pictures",

  /** A switch for admins, and what it is called while it is on. */
  keep: "Keep",
  keeping: "Kept",
  keptNow: "This picture is kept.",
  keptNot: "This picture will be deleted with the others.",

  remove: "Delete this picture",
  removeQuestion: "Delete this picture?",
  removeWhy:
    "If you're in it, you can delete it right away without asking anyone. It will be gone for everyone, including whoever took it.",
  removeNot: "Leave it here",
  removeYes: "Delete picture",
  removed: "Picture deleted.",
  notRemoved: "Couldn't delete the picture. Try again.",
  back: "The picture is back.",
  notShared: "Couldn't share this picture. Try again.",
  notDownloaded: "Couldn't download this picture. Try again.",
  failed: "Couldn't load this picture.",
}
