import type { SortList } from "@/contracts/constants"

const at = (path: string) => window.location.origin + path

/** Where the messages for the chat lead. */
export const chatLinks = {
  /** Every open answer and the way to one's free time on one page: for somebody who owes both. */
  home: () => at("/app"),
  /** What somebody can play and when they are free. */
  me: () => at("/app/me"),
  parts: () => at("/app/me#parts"),
  /** `monday`: opens on that week, "2027-01-04". */
  freeTime: (monday?: string) =>
    at(`/app/me${monday ? `?week=${monday}` : ""}#free-time`),
  rehearsals: (showId: string) => at(`/app/shows/${showId}/rehearsals`),
  /** One rehearsal, also while its time is being chosen: both have the same id. */
  rehearsal: (showId: string, id: string) =>
    at(`/app/shows/${showId}/rehearsals?answers=${id}`),
  /** The lineup with only the reader's own songs. */
  mySongs: (showId: string) => at(`/app/shows/${showId}/lineup?only=mine`),
  /** Who brings what: the second view of the setlist. */
  gear: (showId: string) => at(`/app/shows/${showId}/lineup/gear`),
  /** Without an album: all of them. */
  pictures: (showId: string, albumId?: string) =>
    at(`/app/shows/${showId}/pictures${albumId ? `?album=${albumId}` : ""}`),
  /** One picture after the other, to choose or to skip. */
  sorting: (showId: string) => at(`/app/shows/${showId}/pictures/sort`),
  /** What came out of it. */
  chosen: (showId: string, only?: SortList) =>
    at(
      `/app/shows/${showId}/pictures?album=chosen${only ? `&only=${only}` : ""}`
    ),
  /** One picture on the full screen. `album`: the id of an album, or "chosen". */
  picture: (showId: string, album: string, driveId: string) =>
    at(`/app/shows/${showId}/pictures?album=${album}#${driveId}`),
  /** The pictures that the people of a show took themselves. */
  backstage: (showId: string) =>
    at(`/app/shows/${showId}/pictures?album=backstage`),
  /** The page of either link of a club. With the code of an invite whoever has it can join, with the other one ask. */
  join: (code: string) => at(`/join/${encodeURIComponent(code)}`),
  /** To sign in with another browser. `returnTo`: checked by `safeReturnTo`. */
  login: (returnTo: string | null) =>
    at(returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : "/login"),
}
