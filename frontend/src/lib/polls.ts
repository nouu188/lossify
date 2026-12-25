import type {
  OverviewPollDto,
  PollTimeDto,
  RehearsalPollDto,
} from "@/contracts/api"
import {
  addDaysYmd,
  coversRange,
  MINUTE,
  overlaps,
  rankWindows,
  todayYmd,
  zonedParts,
  zonedToInstant,
  type Interval,
} from "@/contracts/logic"
import type { Texts } from "@/texts"

/**
 * Choosing the time of a rehearsal together: what follows from a poll and somebody's free time. Who may do what is decided by
 * the server and stands in the poll itself.
 */

const namedBy = (
  poll:
    | Pick<RehearsalPollDto, "firstSong" | "fullCast" | "songIds">
    | Pick<OverviewPollDto, "firstSong" | "fullCast" | "songs">
) => ({
  song: poll.firstSong,
  songs: "songs" in poll ? poll.songs : poll.songIds.length,
  fullCast: poll.fullCast,
})
type Named = Parameters<typeof namedBy>[0]

/** Without a time it is called by its songs: "“Tình Cờ” and 3 more songs". */
export const pollName = (t: Texts, poll: Named): string =>
  t.shared.poll.name(namedBy(poll))
/** The same inside a sentence. */
export const pollNameInside = (t: Texts, poll: Named): string =>
  t.shared.poll.nameInside(namedBy(poll))
/** For a message. null: everyone in the show is needed, and the name of the show says enough. */
export const pollNameSent = (t: Texts, poll: Named): string | null =>
  poll.fullCast || !poll.firstSong ? null : pollName(t, poll)

export const spanOfTime = (
  time: Pick<PollTimeDto, "startsAt" | "endsAt">
): Interval => ({
  start: Date.parse(time.startsAt),
  end: Date.parse(time.endsAt),
})

type People = Pick<RehearsalPollDto, "calledMemberIds">

export const isNeededIn = (
  { calledMemberIds }: People,
  meId: string | null
): meId is string => meId !== null && calledMemberIds.includes(meId)

export const answerOf = (time: PollTimeDto, memberId: string | null) =>
  time.answers.find((answer) => answer.memberId === memberId)

/** The times that somebody has said nothing about. */
export const openTimes = (
  { times }: Pick<RehearsalPollDto, "times">,
  memberId: string | null
): PollTimeDto[] => times.filter((time) => !answerOf(time, memberId))

/** Nobody is missing then, and the reader may set it. */
export const readyTimes = ({
  times,
}: Pick<RehearsalPollDto, "times">): PollTimeDto[] =>
  times.filter(
    ({ canSet, counts }) =>
      canSet &&
      counts !== null &&
      counts.yes + counts.late > 0 &&
      counts.no + counts.none === 0
  )

/** For what a show still needs: its songs count as planned until the last of their times is over. */
export const plannedWith = (
  rehearsals: { endsAt: string; fullCast: boolean; songIds: string[] }[],
  polls: Pick<RehearsalPollDto, "times" | "fullCast" | "songIds">[]
) => [
  ...rehearsals,
  ...polls.flatMap(({ times, fullCast, songIds }) => {
    const last = times.at(-1)
    return last ? { endsAt: last.endsAt, fullCast, songIds } : []
  }),
]

/** Needed, and no answer to any time. Only whoever runs it can tell. */
export const silentIn = ({
  calledMemberIds,
  times,
}: People & Pick<RehearsalPollDto, "times">): string[] =>
  calledMemberIds.filter((id) => times.every((time) => !answerOf(time, id)))

/** How many people besides the reader have answered something. */
export const othersWhoAnswered = (
  { times }: Pick<RehearsalPollDto, "times">,
  meId: string | null
): number =>
  new Set(
    times
      .flatMap((time) => time.answers.map((answer) => answer.memberId))
      .filter((id) => id !== meId)
  ).size

/**
 * Under a time, for somebody needed. `settled`: nobody is missing. `who`: names for those who can come, only numbers for the
 * rest. `mineIsSaid`: the reader's own answer stands beside it. null: the reader is told nothing about others.
 */
export function whoComes(
  t: Texts,
  { answers, counts }: PollTimeDto,
  meId: string | null,
  mineIsSaid = false
): { settled: string; who: string } | null {
  if (!counts) return null
  const words = t.shared.poll
  const { yes, late, no, none } = counts
  const mine = answers.find((answer) => answer.memberId === meId)?.reply
  if (yes + late + no === 0) return { settled: "", who: words.noAnswers }
  if (yes > 1 && late + no + none === 0)
    return { settled: words.everyone, who: "" }
  return {
    settled: no + none === 0 && yes + late > 1 ? words.nobodyMissing : "",
    who: words.whoCan({
      yes: {
        names: answers
          .filter((a) => a.reply === "yes" && a.memberId !== meId)
          .map((a) => a.name),
        you: mine === "yes" && !mineIsSaid,
      },
      late: late - Number(mineIsSaid && mine === "late"),
      no: no - Number(mineIsSaid && mine === "no"),
    }),
  }
}

/** Of those who have not answered this time, the ones whose free time covers it. A guess, never an answer. */
export const freeButSilent = (
  time: PollTimeDto,
  { calledMemberIds }: People,
  slotsByMember: ReadonlyMap<string, Interval[]>
): string[] => {
  const { start, end } = spanOfTime(time)
  return calledMemberIds.filter(
    (id) =>
      !answerOf(time, id) &&
      coversRange(slotsByMember.get(id) ?? [], start, end)
  )
}

/** The open times that lie wholly in the reader's free time. To be free at other hours is no "no", so the rest stays open. */
export const timesInFreeTime = (
  open: PollTimeDto[],
  slots: Interval[]
): PollTimeDto[] =>
  open.filter((time) => {
    const { start, end } = spanOfTime(time)
    return !time.clash && coversRange(slots, start, end)
  })

/** People need time to answer, so what Lossify offers for choosing together begins on the day after tomorrow. */
export const POLL_FIRST_DAY = 2
const OFFERED = 4
const LOOK_AHEAD_DAYS = 14

/** Times of the right length in the reader's free time that nobody has named yet, the soonest first. */
export function timesToSuggest({
  slots,
  busy,
  taken,
  minutes,
  usualStart,
  showAt,
  now,
  timeZone,
}: {
  slots: Interval[]
  /** Other rehearsals of the reader. */
  busy: Interval[]
  /** The times that are there already. */
  taken: Interval[]
  minutes: number
  /** "19:00": where to begin when there is more room than the rehearsal takes. */
  usualStart: string
  /** Members suggest nothing after the show. */
  showAt: number
  now: number
  timeZone: string
}): Interval[] {
  const length = minutes * MINUTE
  return rankWindows({
    people: [{ memberId: "me", slots }],
    fromYmd: addDaysYmd(todayYmd(timeZone, now), POLL_FIRST_DAY),
    days: LOOK_AHEAD_DAYS,
    durationMinutes: minutes,
    timeZone,
    busy: [...busy, ...taken].map((time) => ({ memberId: "me", ...time })),
    limit: Infinity,
  })
    .map((window) => {
      const { ymd } = zonedParts(window.start, timeZone)
      const usual = zonedToInstant(ymd, usualStart, timeZone).getTime()
      const start = Math.max(window.start, Math.min(usual, window.end - length))
      return { start, end: start + length }
    })
    .filter(
      (time) => time.end <= showAt && !taken.some((t) => overlaps(t, time))
    )
    .sort((a, b) => a.start - b.start)
    .slice(0, OFFERED)
}
