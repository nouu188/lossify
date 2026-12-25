import { canWait, type Need } from "@/lib/needs"

/** Home is for the reader's own next step first. Everything else is in Club. */
const LINES = 3
const LINES_PER_SHOW = 2
/** About the club itself, not about a show. */
const OF_CLUB: Need["kind"][] = [
  "reported",
  "no-parts",
  "in-no-show",
  "invited",
]

/** Home asks for these itself, above or beside this list: their own answer or free time, and the next show. */
const isOnHome = ({ kind, action }: Need) =>
  kind === "no-show" ||
  ((kind === "answers" ||
    kind === "choosing" ||
    kind === "gear-answers" ||
    kind === "free-time") &&
    "to" in action)

/** The lines Home has room for, in the order of Club, and how many more are due there. */
export function needsOnHome(needs: Need[]): { shown: Need[]; more: number } {
  const due = needs.filter((need) => !canWait(need) && !isOnHome(need))
  const ofShows = due.filter((need) => !OF_CLUB.includes(need.kind))
  // One show with a lot open does not hide that another needs something too.
  const isCrowded = (need: Need) =>
    ofShows
      .slice(0, ofShows.indexOf(need))
      .filter((n) => n.show?.id === need.show?.id).length >= LINES_PER_SHOW
  const first = [
    ...ofShows.filter((need) => !isCrowded(need)),
    ...ofShows.filter(isCrowded),
  ].slice(0, LINES)
  const shown = ofShows.filter((need) => first.includes(need))
  return { shown, more: shown.length > 0 ? due.length - shown.length : 0 }
}
