import type {
  PollTimeDto,
  RehearsalDto,
  RehearsalPollDto,
} from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import {
  endsSameDay,
  MINUTE,
  zonedToInstant,
  type Interval,
} from "@/contracts/logic"
import { why } from "@/contracts/problems"
import type { RehearsalFormValues } from "@/pages/show/rehearsals/rehearsal-model"

/** What the planner changes: a rehearsal, or one whose time is still being chosen. */
export type Planned = RehearsalDto | RehearsalPollDto

export const isPoll = (of: Planned): of is RehearsalPollDto => "state" in of

/** The times that are on its list already, also those somebody has only suggested. */
export const savedTimes = (of: Planned | undefined): PollTimeDto[] =>
  !of ? [] : ((isPoll(of) ? of.times : of.again?.times) ?? [])

export const beginOf = (time: PollTimeDto) => Date.parse(time.startsAt)

export interface ChosenTime extends Interval {
  /** When it is on the list already. */
  saved?: PollTimeDto
}

type Changes = Pick<RehearsalFormValues, "times" | "without">

/** Everything there will be to choose from, the soonest first. */
export function chosenTimes(
  {
    times,
    without,
    durationMinutes,
  }: Changes & Pick<RehearsalFormValues, "durationMinutes">,
  saved: PollTimeDto[]
): ChosenTime[] {
  const kept = saved.filter((time) => !without.includes(beginOf(time)))
  return [
    ...kept.map((time) => ({ start: beginOf(time), saved: time })),
    // Somebody may have suggested the same one meanwhile.
    ...times
      .filter((start) => !kept.some((time) => beginOf(time) === start))
      .map((start) => ({ start })),
  ]
    .sort((a, b) => a.start - b.start)
    .map((time) => ({ ...time, end: time.start + durationMinutes * MINUTE }))
}

/** One that was taken off comes back as it was, with its answers. */
export const withTime = (
  { times, without }: Changes,
  saved: PollTimeDto[],
  start: number
): Changes =>
  saved.some((time) => beginOf(time) === start)
    ? { times, without: without.filter((at) => at !== start) }
    : { times: [...times.filter((at) => at !== start), start], without }

export const withoutTime = (
  { times, without }: Changes,
  saved: PollTimeDto[],
  start: number
): Changes => ({
  times: times.filter((at) => at !== start),
  without: saved.some((time) => beginOf(time) === start)
    ? [...without, start]
    : without,
})

/** Those that members suggest have room of their own. */
export const tooMany = (chosen: ChosenTime[]): string | undefined =>
  chosen.filter(({ saved }) => !saved?.suggestedBy).length > LIMITS.timesPerPoll
    ? why("poll/max-times", { max: LIMITS.timesPerPoll })
    : undefined

export interface Around {
  now: number
  timeZone: string
  /** When the rehearsal is, if it has a time. */
  present?: number
}

/** Why there can be no such rehearsal. */
export function whyNot(
  start: number,
  minutes: number,
  { now, timeZone, present }: Around
): string | undefined {
  if (start <= now) return why("time/past")
  if (!endsSameDay(start, minutes, timeZone)) return why("poll/past-midnight")
  if (start === present) return why("poll/present-time")
}

/** The day and the start that are filled in but not added yet. */
export const typedTime = (
  { date, start }: Pick<RehearsalFormValues, "date" | "start">,
  timeZone: string
): number | null =>
  date && start ? zonedToInstant(date, start, timeZone).getTime() : null

/** How many people have said that they come to one of the times. When it gets longer they are asked once more. */
export const askedAgainWhenLonger = (
  times: PollTimeDto[],
  meId: string | null
): number =>
  new Set(
    times.flatMap(({ answers }) =>
      answers
        // Whoever changes it knows how long it is.
        .filter((a) => a.reply !== "no" && a.memberId !== meId)
        .map((a) => a.memberId)
    )
  ).size
