import type {
  RehearsalDto,
  RehearsalPollDto,
  RehearsalWarning,
  SongDto,
  SpaceMemberDto,
} from "@/contracts/api"
import {
  callWindows,
  MINUTE,
  zonedParts,
  zonedToInstant,
  type Interval,
} from "@/contracts/logic"
import { chatLinks } from "@/lib/chat-links"
import {
  buildCancellation,
  buildPollCancellation,
  buildPollMessage,
  buildRehearsalMessage,
  type RehearsalMessageInput,
} from "@/lib/chat-messages"
import type { Formatter } from "@/lib/format"
import { dayOfYmd } from "@/lib/month-grid"
import { compareNames, memberName } from "@/lib/names"
import { pollName } from "@/lib/polls"
import { fieldErrors } from "@/lib/problem"
import { isJustSet, recentMove } from "@/lib/rehearsal-move"
import { endHm, minutesBetweenHm } from "@/lib/clock"
import type { Texts } from "@/texts"
import type { Choice } from "@/texts/en/show/rehearsals"
import type { TextsOf } from "@/texts/packs"
import type { Send } from "@/texts/values"

/** What the planner edits. Date and times are club-zone wall clock. */
export interface RehearsalFormValues {
  /** In run order. */
  songIds: string[]
  fullCast: boolean
  durationMinutes: number
  /** Empty until a day is chosen: nobody should book today by accident. */
  date: string
  start: string
  end: string
  location: string
  note: string
  /** Everybody chooses the time. Then date and start are one more to add, and there is no end. */
  together: boolean
  /** Where the times to add begin. */
  times: number[]
  /** Where those begin that are taken off the list. What others add meanwhile is in neither, so it stays. */
  without: number[]
}

export type RehearsalFormField = keyof RehearsalFormValues
export type RehearsalFormErrors = Partial<Record<RehearsalFormField, string>>

export const DURATIONS = [60, 90, 120, 180]
const FIVE_MINUTES = 5 * MINUTE

/** When something ends: "19:00" + 90 → "20:30". Past midnight it wraps, which the time-order rule then rejects. */
export function addMinutesToHm(hm: string, minutes: number): string {
  const [h, m] = hm.split(":").map(Number)
  const total = (h * 60 + m + minutes) % 1440
  return endHm(
    `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`
  )
}

export function valuesFromRehearsal(
  r: RehearsalDto,
  timeZone: string
): RehearsalFormValues {
  const start = zonedParts(Date.parse(r.startsAt), timeZone)
  const end = zonedParts(Date.parse(r.endsAt), timeZone)
  return {
    songIds: [...r.songIds],
    fullCast: r.fullCast,
    durationMinutes: Math.round(
      (Date.parse(r.endsAt) - Date.parse(r.startsAt)) / MINUTE
    ),
    date: start.ymd,
    start: start.hm,
    end: endHm(end.hm),
    location: r.location,
    note: r.note,
    ...ONE_TIME,
  }
}

const ONE_TIME = { together: false, times: [], without: [] }

/** Of a rehearsal whose time is being chosen. */
export function valuesFromPoll(
  { songIds, fullCast, minutes, location, note, times }: RehearsalPollDto,
  timeZone: string
): RehearsalFormValues {
  const start = times[0]
    ? zonedParts(Date.parse(times[0].startsAt), timeZone).hm
    : undefined
  return {
    ...emptyValues([...songIds], start ? { ymd: "", hm: start } : undefined),
    fullCast,
    durationMinutes: minutes,
    location,
    note,
    together: true,
  }
}

/** `at`: a time somebody chose already, on the way here. */
export function emptyValues(
  songIds: string[],
  at?: { ymd: string; hm: string }
): RehearsalFormValues {
  const start = at?.hm ?? "19:00"
  return {
    songIds,
    fullCast: false,
    durationMinutes: 120,
    date: at?.ymd ?? "",
    start,
    end: addMinutesToHm(start, 120),
    location: "",
    note: "",
    ...ONE_TIME,
  }
}

/**
 * For another one like the rehearsal that was just planned: the same songs, length and place. The day is open again, the
 * hours are the usual ones as long as the length fits into them, and the note was about the first one.
 */
export function valuesForAnother({
  songIds,
  fullCast,
  durationMinutes,
  location,
  start,
  together,
}: RehearsalFormValues): RehearsalFormValues {
  const usual = emptyValues(songIds)
  const from =
    minutesBetweenHm(usual.start, "24:00") < durationMinutes
      ? start
      : usual.start
  return {
    ...usual,
    fullCast,
    durationMinutes,
    location,
    start: from,
    end: addMinutesToHm(from, durationMinutes),
    together,
  }
}

/** What can change on its own. Start, end and length are one choice. */
const CHOICES: { name: Choice; fields: RehearsalFormField[] }[] = [
  { name: "songs", fields: ["songIds", "fullCast"] },
  { name: "date", fields: ["date"] },
  { name: "time", fields: ["start", "end", "durationMinutes"] },
  { name: "time", fields: ["together", "times", "without"] },
  { name: "place", fields: ["location"] },
  { name: "note", fields: ["note"] },
]

const changedChoices = (
  before: RehearsalFormValues,
  after: RehearsalFormValues
) =>
  CHOICES.filter(({ fields }) =>
    fields.some((f) => JSON.stringify(before[f]) !== JSON.stringify(after[f]))
  )

/** "the place and the note", or "" when nothing on the form is different. */
export const changesInWords = (
  t: TextsOf<"show">,
  before: RehearsalFormValues,
  after: RehearsalFormValues
) =>
  t.rehearsals.changed([
    ...new Set(changedChoices(before, after).map((choice) => choice.name)),
  ])

/** What I changed since `base`, as a patch to put on top of somebody else's version. */
export function myChanges(
  base: RehearsalFormValues,
  mine: RehearsalFormValues
): Partial<RehearsalFormValues> {
  const fields = changedChoices(base, mine).flatMap((choice) => choice.fields)
  return Object.fromEntries(fields.map((field) => [field, mine[field]]))
}

/** The chosen block as instants, or null while the day is open or the times make no sense. */
export function spanOf(
  values: RehearsalFormValues,
  timeZone: string
): Interval | null {
  if (!values.date || !values.start || !values.end) return null
  const start = zonedToInstant(values.date, values.start, timeZone).getTime()
  const end = zonedToInstant(values.date, values.end, timeZone).getTime()
  return end > start ? { start, end } : null
}

/**
 * Where to start inside a window that is longer than the rehearsal: as close as possible to the usual hour,
 * so an all-day window books the evening and not 08:00.
 */
export function startWithin(
  window: Interval,
  usualHm: string,
  durationMinutes: number,
  timeZone: string
): number {
  const usual = zonedToInstant(
    zonedParts(window.start, timeZone).ymd,
    usualHm,
    timeZone
  ).getTime()
  return Math.max(
    window.start,
    Math.min(usual, window.end - durationMinutes * MINUTE)
  )
}

/** Maps a contract path (`startsAt`, `songIds.2`, `body.location`) to a form field. */
export function formField(path: string): RehearsalFormField | null {
  const head = path.replace(/^(body|query)\./, "").split(".")[0]
  if (head === "startsAt") return "start"
  if (head === "endsAt") return "end"
  if (head === "times" || head === "addTimes" || head === "minutes")
    return "times"
  if (
    head === "songIds" ||
    head === "location" ||
    head === "note" ||
    head === "fullCast" ||
    head === "date"
  )
    return head
  return null
}

/** Server 422 / 409 field errors in form-field terms. */
export function serverFormErrors(error: unknown): RehearsalFormErrors {
  const errors: RehearsalFormErrors = {}
  for (const [path, message] of Object.entries(fieldErrors(error))) {
    const field = formField(path)
    if (field) errors[field] ??= message
  }
  return errors
}

export const namesOf = (
  t: Texts,
  ids: string[],
  members: Map<string, SpaceMemberDto>
): string[] => ids.map((id) => memberName(t, members, id)).sort(compareNames)

/** A warning in words. `showNames` maps show ids to names, so a double booking names the other show. */
export function warningText(
  t: TextsOf<"show">,
  w: RehearsalWarning,
  members: Map<string, SpaceMemberDto>,
  showNames?: Map<string, string>
): string {
  const { warnings } = t.rehearsals
  switch (w.type) {
    case "double-booked":
      return warnings.doubleBooked({
        names: namesOf(t, w.memberIds, members),
        show: showNames?.get(w.spaceId ?? ""),
      })
    case "location-busy":
      return warnings.placeTaken
    case "not-free":
      return warnings.notFree({ names: namesOf(t, w.memberIds, members) })
    case "in-past":
      return warnings.past
    case "after-show":
      return warnings.afterShow
    case "no-songs":
      return warnings.noSongs
  }
}

/**
 * Roughly when each person is needed, on whole five minutes: earlier at the start and later at the end,
 * so nobody arrives after their song began.
 */
export function callTimes(
  rehearsal: Interval &
    Pick<RehearsalDto, "fullCast" | "songIds" | "calledMemberIds">,
  songById: Map<string, SongDto>
): Map<string, Interval> {
  const windows = callWindows(
    rehearsal,
    Object.fromEntries(
      rehearsal.songIds.map((id) => [id, songById.get(id)?.parts])
    )
  )
  return new Map(
    Object.entries(windows).map(([id, w]) => [
      id,
      {
        start: Math.floor(w.start / FIVE_MINUTES) * FIVE_MINUTES,
        end: Math.min(
          rehearsal.end,
          Math.ceil(w.end / FIVE_MINUTES) * FIVE_MINUTES
        ),
      },
    ])
  )
}

/** Roughly when each song is due, on whole five minutes. The songs share the time equally and never overlap. */
export function songTimes({ start, end }: Interval, count: number): Interval[] {
  const starts = Array.from({ length: count }, (_, i) => {
    const exact = start + (i * (end - start)) / count
    return Math.floor(exact / FIVE_MINUTES) * FIVE_MINUTES
  })
  return starts.map((from, i) => ({ start: from, end: starts[i + 1] ?? end }))
}

/** What is new about it for the people who are called. `previous`: what it was, when it has moved. */
export const newsOf = (
  r: Pick<RehearsalDto, "startsAt" | "endsAt">,
  previous?: RehearsalDto["previous"]
) => {
  if (!previous) return "planned"
  return previous.startsAt === r.startsAt && previous.endsAt === r.endsAt
    ? "newPlace"
    : "newTime"
}

/** The button that takes the text about it along. */
export const messageName = (
  t: Texts,
  r: Pick<RehearsalDto, "startsAt" | "endsAt">,
  previous?: RehearsalDto["previous"]
): Send => t.shared.send[newsOf(r, previous)]

/** The same for a rehearsal in the list, for as long as its time is news. */
export const newsName = (t: Texts, r: RehearsalDto, now: number): Send =>
  isJustSet(r, now)
    ? t.shared.send.setTime
    : messageName(t, r, recentMove(r, now))

export interface MessageContext {
  meId: string | null
  isManager: boolean
  format: Formatter
  showName: string
  songById: Map<string, SongDto>
  memberById: Map<string, SpaceMemberDto>
}

const messageInput = (
  t: Texts,
  r: RehearsalDto,
  { format, showName, songById, memberById }: MessageContext
): RehearsalMessageInput => ({
  showName,
  when: format.when(r.startsAt, r.endsAt),
  location: r.location,
  note: r.note,
  songs: r.songIds.map((id) => songById.get(id)?.title ?? t.shared.removedSong),
  wholeCast: r.fullCast,
  called: namesOf(t, r.calledMemberIds, memberById),
  link: chatLinks.rehearsal(r.spaceId, r.id),
})

/**
 * Who still has to say whether they come. After a time was chosen together most have answered already. "nobody": it is a
 * question to everybody, whatever `meId`, who sends it, has said. null: all have answered.
 */
function waitingFor(
  t: Texts,
  { calledMemberIds, replies }: RehearsalDto,
  members: Map<string, SpaceMemberDto>,
  meId: string | null
) {
  const hasSaid = (id: string) => replies.some((r) => r.memberId === id)
  if (!calledMemberIds.some((id) => id !== meId && hasSaid(id))) return "nobody"
  const left = calledMemberIds.filter((id) => !hasSaid(id))
  return left.length === 0 ? null : namesOf(t, left, members)
}

/** Group-chat text for a rehearsal. `previous`: what it was, when it has moved. */
export const chatMessage = (
  t: Texts,
  r: RehearsalDto,
  ctx: MessageContext,
  previous?: RehearsalDto["previous"]
): string =>
  buildRehearsalMessage(t, {
    ...messageInput(t, r, ctx),
    isJustSet: isJustSet(r, Date.now()),
    // Whoever does not run it can only have set a time that everybody had answered.
    waiting: ctx.isManager ? waitingFor(t, r, ctx.memberById, ctx.meId) : null,
    previous: previous
      ? {
          when: ctx.format.when(previous.startsAt, previous.endsAt),
          location: previous.location,
        }
      : undefined,
  })

const pollInput = (t: Texts, poll: RehearsalPollDto, ctx: MessageContext) => ({
  showName: ctx.showName,
  location: poll.location,
  note: poll.note,
  songs: poll.songIds.map(
    (id) => ctx.songById.get(id)?.title ?? t.shared.removedSong
  ),
  wholeCast: poll.fullCast,
  called: namesOf(t, poll.calledMemberIds, ctx.memberById),
  link: chatLinks.rehearsal(poll.spaceId, poll.id),
  name: pollName(t, poll),
  longer: poll.minutesBefore === null ? undefined : poll.minutes,
})

/** Group-chat text that asks which times suit everybody. `present`: when it is, if it has a time already. */
export const pollMessage = (
  t: Texts,
  poll: RehearsalPollDto,
  ctx: MessageContext,
  present?: Pick<RehearsalDto, "startsAt" | "endsAt">
): string =>
  buildPollMessage(
    t,
    {
      ...pollInput(t, poll, ctx),
      times: poll.times.map((time) =>
        ctx.format.when(time.startsAt, time.endsAt)
      ),
      answerBy: poll.answerBy ? dayOfYmd(poll.answerBy) : null,
    },
    present && ctx.format.when(present.startsAt, present.endsAt)
  )

export const pollCancellation = (
  t: Texts,
  poll: RehearsalPollDto,
  ctx: MessageContext
): string => buildPollCancellation(t, pollInput(t, poll, ctx))

export const cancellationMessage = (
  t: Texts,
  r: RehearsalDto,
  ctx: MessageContext
): string => buildCancellation(t, messageInput(t, r, ctx))
