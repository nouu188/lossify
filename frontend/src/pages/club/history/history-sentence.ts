import type { ClubEventDto } from "@/contracts/api"
import { CLUB_EVENT_GROUPS, FORMER_MEMBER } from "@/contracts/constants"
import type { Formatter } from "@/lib/format"
import type { Name, Piece } from "@/texts/en/club/history"
import type { TextsOf } from "@/texts/packs"

type Words = TextsOf<"club">["history"]
type Change = ClubEventDto["changes"][number]

export type { Piece }

export interface HistoryEntry {
  sentence: Piece[]
  /** Several things changed at once: one line for each. */
  details: Piece[][]
}

const KINDS = new Set<string>(Object.values(CLUB_EVENT_GROUPS).flat())
/** Not when the server is newer than this page: there is no sentence for it yet. */
export const isKnownEvent = ({ kind }: ClubEventDto): boolean => KINDS.has(kind)

/** What happened, as a sentence without a full stop. "You" for the reader. */
export function historyEntry(
  t: Words,
  event: ClubEventDto,
  format: Formatter
): HistoryEntry {
  if (event.kind === "show-changed" && event.changes.length > 1)
    return {
      sentence: t.showChanged({ who: whoOf(t, event), show: showOf(event) }),
      details: event.changes.map((change) => detail(t, change, format)),
    }
  return { sentence: sentenceOf(t, event, format), details: [] }
}

const whoOf = (t: Words, { actorIsYou, actorName }: ClubEventDto): Name => ({
  name: actorIsYou
    ? t.you
    : actorName === FORMER_MEMBER
      ? t.formerMember
      : actorName,
})
const linked = (event: ClubEventDto, name: string | null): Name | null =>
  name === null
    ? null
    : { name, to: event.spaceId ? `/app/shows/${event.spaceId}` : undefined }
const showOf = (event: ClubEventDto) => linked(event, event.subject)

function sentenceOf(t: Words, event: ClubEventDto, format: Formatter): Piece[] {
  const who = whoOf(t, event)
  const n = event.count ?? 0
  /** Somebody who never signed in has no name, and a deleted account has none any more. */
  const person = event.subject === null ? null : { name: event.subject }
  switch (event.kind) {
    case "member-joined":
      if (event.via === "link") return t.joinedByLink({ who })
      if (event.via === "request") return t.joinedByRequest({ who, by: person })
      return event.via === "email"
        ? t.joinedByEmail({ who })
        : t.joined({ who })
    case "members-added":
      return t.invited({ who, n })
    case "invitations-taken-back":
      return t.tookBack({ who, n })
    case "requests-declined":
      return t.declined({ who, n })
    case "member-left":
      return t.left({ who })
    case "member-removed":
      return t.removed({ who, person })
    case "admin-added":
      return t.adminAdded({ who, person })
    case "admin-removed":
      return t.adminRemoved({ who, person })
    case "show-created":
      return t.showCreated({ who, show: showOf(event) })
    case "show-deleted":
      return t.showDeleted({ who, show: showOf(event) })
    case "show-changed":
      return changed(t, event, who, format)
    case "show-admin-added":
      return t.showAdminAdded({
        who,
        person,
        show: linked(event, event.showName),
      })
    case "show-admin-removed":
      return t.showAdminRemoved({
        who,
        person,
        show: linked(event, event.showName),
      })
    case "pictures-added":
      return t.picturesAdded({ who, show: showOf(event) })
    case "pictures-removed":
      return t.picturesRemoved({ who, show: showOf(event) })
    case "sort-started":
      return t.sortStarted({ who, show: showOf(event) })
    case "sort-removed":
      return t.sortRemoved({ who, show: showOf(event) })
    case "club-started":
      return t.clubStarted({ who })
    case "club-renamed": {
      const [name] = event.changes
      return name
        ? t.clubRenamed({
            who,
            from: { name: name.before },
            to: { name: name.after },
          })
        : t.clubRenamedSomehow({ who })
    }
    case "parts-changed":
      return t.partsChanged({ who })
    case "parts-in-vietnamese":
      return t.partsInVietnamese({ who })
    case "parts-in-english":
      return t.partsInEnglish({ who })
    // There was none that worked: it was off, or its time was over.
    case "invite-on":
      return t.inviteOn({ who })
    case "invite-reset":
      return t.inviteReset({ who })
    case "invite-off":
      return t.inviteOff({ who })
    case "ask-link-on":
      return t.askLinkOn({ who })
    case "ask-link-reset":
      return t.askLinkReset({ who })
    case "ask-link-off":
      return t.askLinkOff({ who })
    case "show-admins-invite-on":
      return t.showAdminsInviteOn({ who })
    case "show-admins-invite-off":
      return t.showAdminsInviteOff({ who })
    case "members-pictures-on":
      return t.membersPicturesOn({ who })
    case "members-pictures-off":
      return t.membersPicturesOff({ who })
    case "ai-on":
      return t.aiOn({ who })
    case "ai-off":
      return t.aiOff({ who })
    // Left out by isKnownEvent. A kind that was forgotten above does not compile.
    default:
      void (event.kind satisfies never)
      return []
  }
}

/** One thing about a show is different. */
function changed(
  t: Words,
  event: ClubEventDto,
  who: Name,
  format: Formatter
): Piece[] {
  const show = showOf(event)
  const [change] = event.changes
  if (!change) return t.showChanged({ who, show })
  const from = { name: change.before }
  const to = { name: change.after }
  switch (change.field) {
    case "name":
      return t.showRenamed({ who, show, from })
    case "date":
      return t.showDate({ who, show, ...dates(change, format) })
    case "venue":
      if (!change.before) return t.showVenueSet({ who, show, to })
      if (!change.after) return t.showVenueRemoved({ who, show, from })
      return t.showVenue({ who, show, from, to })
  }
}

function detail(t: Words, change: Change, format: Formatter): Piece[] {
  const nameOf = (name: string) => (name ? { name } : null)
  const { before, after } = change
  switch (change.field) {
    case "name":
      return t.nameLine({ from: { name: before }, to: { name: after } })
    case "date":
      return t.dateLine(dates(change, format))
    case "venue":
      return t.venueLine({ from: nameOf(before), to: nameOf(after) })
  }
}

/** The day; also the time when that is what changed; the year when it is another one. */
function dates({ before, after }: Change, format: Formatter) {
  const year = (iso: string) => format.dateParts(iso).year
  const withYear = year(before) !== year(after)
  const date = (iso: string) => format.dayShort(iso, withYear)
  if (format.time(before) === format.time(after))
    return { from: date(before), to: date(after) }
  const withTime = (iso: string) => `${date(iso)}, ${format.time(iso)}`
  return date(before) === date(after)
    ? { from: withTime(before), to: format.time(after) }
    : { from: withTime(before), to: withTime(after) }
}

export interface HistoryDay {
  /** The first entry's time, for the heading. */
  at: string
  events: ClubEventDto[]
}

/** Newest first, as they come, one group for each day in club time. */
export function groupByDay(
  events: ClubEventDto[],
  format: Formatter
): HistoryDay[] {
  const days: HistoryDay[] = []
  for (const event of events) {
    const day = days.at(-1)
    if (day && format.fullDate(day.at) === format.fullDate(event.at))
      day.events.push(event)
    else days.push({ at: event.at, events: [event] })
  }
  return days
}

/** "Today", "Yesterday", "Tue 22 Dec", and the year once it is another one. */
export function dayTitle(
  t: Words,
  iso: string,
  format: Formatter,
  now: number
): string {
  const days = format.daysUntil(iso, now)
  if (days === 0) return t.today
  if (days === -1) return t.yesterday
  const { year } = format.dateParts(new Date(now).toISOString())
  return format.dateParts(iso).year === year
    ? format.day(iso)
    : format.fullDate(iso)
}
