import {
  createRehearsalSchema,
  updatePollSchema,
  updateRehearsalSchema,
  type CreateRehearsalInput,
  type UpdatePollInput,
  type UpdateRehearsalInput,
} from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { zonedToInstant } from "@/contracts/logic"
import { why } from "@/contracts/problems"
import {
  beginOf,
  chosenTimes,
  savedTimes,
  tooMany,
  typedTime,
  whyNot,
  withTime,
  type Around,
  type Planned,
} from "@/pages/show/rehearsals/planner/chosen-times"
import {
  formField,
  type RehearsalFormErrors,
  type RehearsalFormValues,
} from "@/pages/show/rehearsals/rehearsal-model"

/*
 * What the planner checks before it sends anything. The rules are those of the contract, and they are a lot of code, so
 * they come after the page (`load-checks.ts`).
 */

export type RehearsalValidation =
  | { ok: true; input: CreateRehearsalInput }
  | { ok: true; input: UpdateRehearsalInput; version: number }
  | { ok: false; errors: RehearsalFormErrors }

/**
 * Turns the form into the exact request body. Uses the contract schemas so the client and server rules
 * cannot drift. Warnings never block; only these hard rules do.
 */
export function validateRehearsal(
  values: RehearsalFormValues,
  timeZone: string,
  version?: number
): RehearsalValidation {
  const errors: RehearsalFormErrors = {}
  if (!values.fullCast && values.songIds.length > LIMITS.songsPerRehearsal)
    errors.songIds = why("rehearsal/max-songs", {
      max: LIMITS.songsPerRehearsal,
    })
  if (!values.location.trim()) errors.location = why("rehearsal/no-place")
  if (!values.date) errors.date = why("rehearsal/no-day")
  if (!values.start) errors.start = why("rehearsal/no-start")
  if (!values.end) errors.end = why("rehearsal/no-end")

  // A stand-in day, so an empty date still lets the schema report every other field at once.
  const day = values.date || "2000-01-01"
  const startMs = zonedToInstant(
    day,
    values.start || "00:00",
    timeZone
  ).getTime()
  const endMs = zonedToInstant(day, values.end || "23:59", timeZone).getTime()
  if (endMs <= startMs) errors.end ??= why("time/end-first")

  const candidate = {
    startsAt: new Date(startMs).toISOString(),
    endsAt: new Date(endMs).toISOString(),
    location: values.location.trim(),
    note: values.note.trim(),
    fullCast: values.fullCast,
    songIds: values.fullCast ? [] : values.songIds,
  }
  const parsed =
    version === undefined
      ? createRehearsalSchema.safeParse(candidate)
      : updateRehearsalSchema.safeParse({ ...candidate, version })
  const all = {
    ...(parsed.success ? {} : issuesToErrors(parsed.error.issues)),
    ...errors,
  }
  if (!parsed.success || Object.keys(all).length > 0)
    return { ok: false, errors: all }
  return version === undefined
    ? { ok: true, input: parsed.data }
    : { ok: true, input: { ...parsed.data, version }, version }
}

export function issuesToErrors(
  issues: { path: PropertyKey[]; message: string }[]
): RehearsalFormErrors {
  const errors: RehearsalFormErrors = {}
  for (const issue of issues) {
    const field = formField(String(issue.path[0] ?? ""))
    if (field) errors[field] ??= issue.message
  }
  return errors
}

export type TimesValidation =
  | { ok: true; input: UpdatePollInput }
  | { ok: false; errors: RehearsalFormErrors }

/**
 * The form as a request. A time that is filled in counts, also when nobody has pressed "Add this time": what a form shows is
 * what it saves. `of`: what is being changed. `onlyTimes`: for a rehearsal that is set, whose songs and place stay as they are.
 */
export function validateTimes(
  values: RehearsalFormValues,
  of: Planned | undefined,
  { onlyTimes = false, ...around }: Around & { onlyTimes?: boolean }
): TimesValidation {
  const saved = savedTimes(of)
  const { durationMinutes: minutes } = values
  // Its songs may all have left the setlist, and nothing here changes them.
  const fullCast = onlyTimes || values.fullCast
  const typed = typedTime(values, around.timeZone)
  const changes = {
    ...values,
    ...(typed === null ? {} : withTime(values, saved, typed)),
  }
  const chosen = chosenTimes(changes, saved)
  const added = chosen.filter((time) => !time.saved)
  const errors: RehearsalFormErrors = {}
  const impossible = chosen
    .map(({ start, saved }) =>
      // One that is there already was possible once. Only the length can be new to it.
      whyNot(start, minutes, saved ? { ...around, now: 0 } : around)
    )
    .find((reason) => reason !== undefined)
  const wrong =
    chosen.length === 0 ? why("poll/none") : (tooMany(chosen) ?? impossible)
  if (wrong) errors.times = wrong
  if (!fullCast && values.songIds.length > LIMITS.songsPerRehearsal)
    errors.songIds = why("rehearsal/max-songs", {
      max: LIMITS.songsPerRehearsal,
    })

  const parsed = updatePollSchema.safeParse({
    minutes,
    location: values.location.trim(),
    note: values.note.trim(),
    fullCast,
    songIds: fullCast ? [] : values.songIds,
    addTimes: added.map(({ start }) => new Date(start).toISOString()),
    removeTimeIds: saved
      .filter((time) => changes.without.includes(beginOf(time)))
      .map((time) => time.id),
    version: of?.version ?? 1,
  })
  const all = {
    ...(parsed.success ? {} : issuesToErrors(parsed.error.issues)),
    ...errors,
  }
  return !parsed.success || Object.keys(all).length > 0
    ? { ok: false, errors: all }
    : { ok: true, input: parsed.data }
}
