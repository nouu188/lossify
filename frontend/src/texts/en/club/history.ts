import type { ClubEventGroup } from "@/contracts/constants"
import { pieces } from "@/texts/say"
import { count } from "@/texts/en/words"

/** What someone typed: a person, a show, a venue, the club. Always set off from our own words. */
export interface Name {
  name: string
  /** It still exists, so it is a link. */
  to?: string
}
export type Piece = string | Name
type Who = { who: Name }
type About = Who & { person: Name | null }
type Show = Who & { show: Name | null }
type FromTo<T> = { from: T; to: T }

const someone = (person: Name | null): Piece => person ?? "a former member"
const aShow = (show: Name | null): Piece => show ?? "a show"
const say = pieces<Piece>

/** The club's history: sentences without a full stop. */
export const history = {
  intro: "Changes in the past year. The history can't be edited.",
  empty: "No changes yet",
  emptyMore:
    "From now on, you'll see here who joins or leaves, and who changes a show or the club.",
  showOnly: "Show only",
  filters: {
    all: "Everything",
    people: "People",
    shows: "Shows",
    club: "Club",
  } satisfies Record<ClubEventGroup | "all", string>,
  nothing: {
    people: "Nothing about people yet",
    shows: "Nothing about shows yet",
    club: "Nothing about the club yet",
  } satisfies Record<ClubEventGroup, string>,
  showEverything: "Show everything",
  what: "the history",
  whatPart: "this part of the history",
  whatOlder: "older entries",
  showOlder: "Show older",
  olderCame: (n: number) => count(n, "older entry", "older entries"),
  end: "That's everything from the past year.",
  today: "Today",
  yesterday: "Yesterday",

  you: "You",
  /** Who did it, once their account is deleted. */
  formerMember: "A former member",
  joined: ({ who }: Who) => say`${who} joined the club`,
  joinedByLink: ({ who }: Who) => say`${who} joined with the invite link`,
  joinedByEmail: ({ who }: Who) =>
    say`${who} joined after an invitation by email`,
  /** `by`: the club admin who accepted, until their account is deleted. */
  joinedByRequest: ({ who, by }: Who & { by: Name | null }) =>
    by
      ? say`${who} joined, accepted by ${by}`
      : say`${who} joined after a request`,
  invited: ({ who, n }: Who & { n: number }) =>
    say`${who} invited ${count(n, "person", "people")} by email`,
  tookBack: ({ who, n }: Who & { n: number }) =>
    say`${who} withdrew ${count(n, "invitation")}`,
  declined: ({ who, n }: Who & { n: number }) =>
    say`${who} declined ${count(n, "request")}`,
  left: ({ who }: Who) => say`${who} left the club`,
  removed: ({ who, person }: About) =>
    say`${who} removed ${someone(person)} from the club`,
  adminAdded: ({ who, person }: About) =>
    say`${who} made ${someone(person)} a club admin`,
  adminRemoved: ({ who, person }: About) =>
    say`${who} removed ${someone(person)} as club admin`,
  showCreated: ({ who, show }: Show) => say`${who} created ${aShow(show)}`,
  showDeleted: ({ who, show }: Show) => say`${who} deleted ${aShow(show)}`,
  showChanged: ({ who, show }: Show) => say`${who} changed ${aShow(show)}`,
  showRenamed: ({ who, show, from }: Show & { from: Name }) =>
    say`${who} renamed ${from} to ${aShow(show)}`,
  showDate: ({ who, show, from, to }: Show & FromTo<string>) =>
    say`${who} moved ${aShow(show)} from ${from} to ${to}`,
  showVenue: ({ who, show, from, to }: Show & FromTo<Name>) =>
    say`${who} changed the venue of ${aShow(show)} from ${from} to ${to}`,
  showVenueSet: ({ who, show, to }: Show & { to: Name }) =>
    say`${who} set the venue of ${aShow(show)} to ${to}`,
  showVenueRemoved: ({ who, show, from }: Show & { from: Name }) =>
    say`${who} removed the venue of ${aShow(show)}, which was ${from}`,
  showAdminAdded: ({ who, person, show }: About & Show) =>
    say`${who} made ${someone(person)} a show admin of ${aShow(show)}`,
  showAdminRemoved: ({ who, person, show }: About & Show) =>
    say`${who} removed ${someone(person)} as show admin of ${aShow(show)}`,
  picturesAdded: ({ who, show }: Show) =>
    say`${who} added pictures to ${aShow(show)}`,
  picturesRemoved: ({ who, show }: Show) =>
    say`${who} removed pictures from ${aShow(show)}`,
  sortStarted: ({ who, show }: Show) =>
    say`${who} asked for help sorting the pictures of ${aShow(show)}`,
  sortRemoved: ({ who, show }: Show) =>
    say`${who} removed the sorted pictures of ${aShow(show)}`,
  clubStarted: ({ who }: Who) => say`${who} started the club`,
  clubRenamed: ({ who, from, to }: Who & FromTo<Name>) =>
    say`${who} renamed the club from ${from} to ${to}`,
  clubRenamedSomehow: ({ who }: Who) => say`${who} renamed the club`,
  partsChanged: ({ who }: Who) => say`${who} changed the club's parts`,
  partsInVietnamese: ({ who }: Who) =>
    say`${who} changed the parts to Vietnamese names`,
  partsInEnglish: ({ who }: Who) =>
    say`${who} changed the parts to English names`,
  inviteOn: ({ who }: Who) => say`${who} created an invite link`,
  inviteReset: ({ who }: Who) => say`${who} replaced the invite link`,
  inviteOff: ({ who }: Who) => say`${who} turned off the invite link`,
  askLinkOn: ({ who }: Who) =>
    say`${who} turned on the link for asking to join`,
  askLinkReset: ({ who }: Who) =>
    say`${who} replaced the link for asking to join`,
  askLinkOff: ({ who }: Who) =>
    say`${who} turned off the link for asking to join`,
  showAdminsInviteOn: ({ who }: Who) =>
    say`${who} allowed show admins to invite people`,
  showAdminsInviteOff: ({ who }: Who) =>
    say`${who} stopped show admins from inviting people`,
  membersPicturesOn: ({ who }: Who) =>
    say`${who} let everyone in a show add backstage pictures`,
  membersPicturesOff: ({ who }: Who) =>
    say`${who} let only admins add backstage pictures`,
  aiOn: ({ who }: Who) => say`${who} turned on Lossify AI for the club`,
  aiOff: ({ who }: Who) => say`${who} turned off Lossify AI for the club`,

  /** One line for each thing when several changed at once. */
  nameLine: ({ from, to }: FromTo<Name>) => say`Name: from ${from} to ${to}`,
  dateLine: ({ from, to }: FromTo<string>) => say`Date: from ${from} to ${to}`,
  venueLine: ({ from, to }: FromTo<Name | null>) => {
    if (!to) return say`Venue: removed, it was ${from ?? ""}`
    return from
      ? say`Venue: from ${from} to ${to}`
      : say`Venue: ${to}, none before`
  },
}
