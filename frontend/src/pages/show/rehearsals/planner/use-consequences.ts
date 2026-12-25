import { useMemo } from "react"

import type {
  RehearsalDto,
  RehearsalPollDto,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import {
  addDaysYmd,
  calledMemberIds,
  DAY,
  lineupSongIds,
  rankWindows,
  rehearsalWarnings,
  rehearsedSongIds,
  todayYmd,
  zonedParts,
  type Interval,
} from "@/contracts/logic"
import { POLL_FIRST_DAY } from "@/lib/polls"
import { toBooking, type Booking } from "@/pages/show/rehearsals/bookings"
import { attendance } from "@/pages/show/rehearsals/planner/attendance"
import {
  chosenTimes,
  savedTimes,
} from "@/pages/show/rehearsals/planner/chosen-times"
import type { Situation } from "@/pages/show/rehearsals/planner/hour-counts"
import { distinctWindows } from "@/pages/show/rehearsals/planner/window-words"
import {
  callTimes,
  songTimes,
  spanOf,
  type RehearsalFormValues,
} from "@/pages/show/rehearsals/rehearsal-model"
import type { useFreeTime } from "@/pages/show/rehearsals/use-schedule-data"

const LOOK_AHEAD_DAYS = 14
const SUGGESTIONS = 8

export interface PlannerData {
  space: SpaceDto
  /** The rehearsal being edited, as the server has it now. */
  rehearsal: RehearsalDto | undefined
  /** The one being edited while it has no time yet. */
  poll?: RehearsalPollDto
  /** Every rehearsal of the show, this one included. */
  rehearsals: RehearsalDto[]
  /** The same of those without a time. */
  polls: RehearsalPollDto[]
  /** What the club's other shows have booked. */
  otherShows: Booking[]
  songById: Map<string, SongDto>
  memberById: Map<string, SpaceMemberDto>
  showNames: Map<string, string>
  freeTime: ReturnType<typeof useFreeTime>
  /** Whoever is planning. */
  meId: string | null
  now: number
  timeZone: string
}

/** Everything that follows from the values on the form: who is called, who can come, and which times suit. */
export function useConsequences(
  {
    space,
    rehearsal,
    poll,
    rehearsals,
    polls,
    otherShows,
    songById,
    memberById,
    freeTime,
    meId,
    now,
    timeZone,
  }: PlannerData,
  values: RehearsalFormValues
) {
  // Closed, it is still in memory if it was open before.
  const slotsByMember = freeTime.isClosed ? null : freeTime.slotsByMember
  const lineupSongs = useMemo(
    () => lineupSongIds(space.lineup).flatMap((id) => songById.get(id) ?? []),
    [space.lineup, songById]
  )
  const siblings = useMemo(
    () => rehearsals.filter((r) => r.id !== rehearsal?.id),
    [rehearsals, rehearsal?.id]
  )
  const others = useMemo(
    () => [...siblings.map(toBooking), ...otherShows],
    [siblings, otherShows]
  )

  const pickedSongs = useMemo(
    () =>
      values.songIds.flatMap(
        (id) => lineupSongs.find((s) => s.id === id) ?? []
      ),
    [values.songIds, lineupSongs]
  )
  const pickedIds = pickedSongs.map((s) => s.id)
  const calledIds = useMemo(
    () =>
      calledMemberIds(
        { fullCast: values.fullCast, songIds: pickedSongs.map((s) => s.id) },
        Object.fromEntries(pickedSongs.map((s) => [s.id, s.parts])),
        [...memberById.keys()]
      ),
    [values.fullCast, pickedSongs, memberById]
  )

  // Several times have no single forecast.
  const span = values.together ? null : spanOf(values, timeZone)
  // Nobody is asked about a rehearsal that has been: a wrong place that is corrected afterwards leaves the answers alone.
  const isBehind = span !== null && span.end <= now
  const moved =
    rehearsal !== undefined &&
    !isBehind &&
    (span?.start !== Date.parse(rehearsal.startsAt) ||
      span?.end !== Date.parse(rehearsal.endsAt) ||
      values.location.trim() !== rehearsal.location)
  // Moving asks everybody again. Only whoever moves it keeps their own yes, because they know the new time.
  const answers = rehearsal?.replies ?? []
  const kept = answers.filter(
    (r) => !moved || (r.memberId === meId && r.reply === "yes")
  )
  // Without their free time it would say of everybody that they have marked none.
  const attendees =
    span === null || !slotsByMember
      ? null
      : attendance({
          span,
          windows: callTimes(
            {
              ...span,
              fullCast: values.fullCast,
              songIds: pickedIds,
              calledMemberIds: calledIds,
            },
            songById
          ),
          slotsByMember,
          others,
          replies: kept,
          now,
          timeZone,
        })

  const showDay = zonedParts(Date.parse(space.eventAt), timeZone).ymd
  const today = todayYmd(timeZone, now)
  const daysToShow = (Date.parse(showDay) - Date.parse(today)) / DAY
  const days =
    daysToShow > 0 ? Math.min(LOOK_AHEAD_DAYS, daysToShow) : LOOK_AHEAD_DAYS
  // People need time to answer, unless there is not so much left before the show.
  const firstDay = values.together && days > POLL_FIRST_DAY ? POLL_FIRST_DAY : 0
  const offeredFrom = addDaysYmd(today, firstDay)
  const bestTimes = useMemo(() => {
    if (!slotsByMember) return []
    const ranked = rankWindows({
      people: calledIds.map((memberId) => ({
        memberId,
        slots: slotsByMember.get(memberId) ?? [],
      })),
      fromYmd: offeredFrom,
      days: days - firstDay,
      durationMinutes: values.durationMinutes,
      timeZone,
      busy: others.flatMap((b) =>
        b.calledMemberIds.map((memberId) => ({
          memberId,
          start: b.start,
          end: b.end,
        }))
      ),
      notBefore: now,
      limit: Infinity,
    })
    return distinctWindows(ranked).slice(0, SUGGESTIONS)
  }, [
    slotsByMember,
    calledIds,
    offeredFrom,
    firstDay,
    days,
    values.durationMinutes,
    timeZone,
    others,
    now,
  ])
  /** What the numbers of every hour depend on. null: free time is not for the reader, or not loaded. */
  const situation = useMemo(
    (): Situation | null =>
      slotsByMember && {
        ids: calledIds,
        slotsByMember,
        others,
        spaceId: space.id,
        showStart: Date.parse(space.eventAt),
        now,
        timeZone,
        offeredFrom,
      },
    [
      slotsByMember,
      calledIds,
      others,
      space.id,
      space.eventAt,
      now,
      timeZone,
      offeredFrom,
    ]
  )
  const noFreeTimeIds = calledIds.filter(
    (id) =>
      !slotsByMember
        ?.get(id)
        ?.some((slot) => slot.end > now && slot.start < now + days * DAY)
  )

  // People are judged one by one in the panel. These are about the booking itself.
  const warningsAt = (time: Interval) =>
    rehearsalWarnings(
      {
        id: rehearsal?.id,
        spaceId: space.id,
        start: time.start,
        end: time.end,
        location: values.location.trim(),
        fullCast: values.fullCast,
        songIds: pickedIds,
        calledMemberIds: calledIds,
      },
      { others, slotsByMember: {}, now, showAt: Date.parse(space.eventAt) }
    )
  const warnings = span
    ? warningsAt(span).filter(
        (w) =>
          w.type === "in-past" ||
          w.type === "after-show" ||
          w.type === "location-busy"
      )
    : []
  /** Everything people will have to choose from. No panel says who is somewhere else then, so its warnings do. */
  const times = values.together
    ? chosenTimes(values, savedTimes(rehearsal ?? poll)).map((time) => ({
        ...time,
        warnings: warningsAt(time).filter(
          (w) =>
            w.type === "after-show" ||
            w.type === "location-busy" ||
            w.type === "double-booked"
        ),
      }))
    : []

  const timesBooked = useMemo(() => {
    const lineupIds = lineupSongIds(space.lineup)
    const count = new Map<string, number>()
    for (const r of siblings)
      for (const id of rehearsedSongIds(r, lineupIds))
        count.set(id, (count.get(id) ?? 0) + 1)
    return count
  }, [siblings, space.lineup])

  const beingChosen = new Set(
    polls
      .filter((p) => p.id !== poll?.id)
      .flatMap((p) => rehearsedSongIds(p, lineupSongIds(space.lineup)))
  )

  return {
    lineupSongs,
    timesBooked,
    beingChosen,
    pickedSongs,
    removedCount: values.songIds.length - pickedIds.length,
    calledIds,
    span,
    times,
    attendees,
    /** People to ask for their free time: unknown at the chosen time, or in general while none is chosen. */
    unknownIds:
      attendees
        ?.filter((a) => a.likelihood === "unsure")
        .map((a) => a.memberId) ?? noFreeTimeIds,
    bestTimes,
    situation,
    /** The show is so near that the days of the suggested times end with it. */
    untilShow: daysToShow > 0 && daysToShow < LOOK_AHEAD_DAYS,
    /** Called people who have marked nothing in the days of the suggested times. */
    noFreeTimeIds,
    /** Rough clock start of each song in run order. */
    songStarts: span
      ? songTimes(span, pickedIds.length).map(({ start }) => start)
      : null,
    /** How many of the called people have answered and are asked again after saving. */
    askedAgain: answers.filter(
      (r) => !kept.includes(r) && calledIds.includes(r.memberId)
    ).length,
    warnings,
  }
}
