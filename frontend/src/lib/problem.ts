import type { FieldValues, Path, UseFormSetError } from "react-hook-form"

import type { ProblemDto } from "@/contracts/api"
import {
  asMessage,
  inWords,
  readWhy,
  type ProblemReason,
} from "@/contracts/problems"
import { languageNow, textsNow, type Texts } from "@/texts"

/** Error shape produced by `baseQuery` (see app/api/base-api.ts). */
export interface ApiError {
  status:
    number | "FETCH_ERROR" | "PARSING_ERROR" | "TIMEOUT_ERROR" | "CUSTOM_ERROR"
  problem: ProblemDto | null
  offline: boolean
  /** Seconds from the Retry-After header on 429 responses. */
  retryAfter?: number
}

/** Is this the API's error answer? A proxy in between may answer with something else. */
export function isProblemDto(value: unknown): value is ProblemDto {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { status?: unknown }).status === "number" &&
    typeof (value as { code?: unknown }).code === "string"
  )
}

export function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    "offline" in value
  )
}

function problemOf(error: unknown): ProblemDto | null {
  if (isApiError(error)) return error.problem
  if (isProblemDto(error)) return error
  return null
}

/**
 * User-facing message for a failed request, in the reader's language. `fallback` says what did not work; it is shown
 * when the server gave no reason, or one that this version of the app does not know.
 */
export function problemMessage(error: unknown, fallback: string): string {
  const t = textsNow()
  if (isApiError(error) && error.offline) return t.common.needsConnection
  const problem = problemOf(error)
  const { reason, values } = problem ?? {}
  const said = reason && inWords(t.problems, { reason, values })
  if (said) return said
  // The server knows which limit it was. A proxy in front of it says at most how long to wait.
  if (isApiError(error) && error.status === 429 && !problem?.detail)
    return t.common.tooManyTries(error.retryAfter || 30)
  return (languageNow() === "en" && problem?.detail) || fallback
}

/** Is one of these what the server says is the matter? */
export const isBecause = (error: unknown, ...reasons: ProblemReason[]) =>
  reasons.some((reason) => reason === problemOf(error)?.reason)

/**
 * Why a page can't be shown, when it is not the connection of the reader: "check your connection" would send them the wrong
 * way. Undefined when it may well be. An answer that is not ours comes from a host that does not let Lossify through.
 */
export function notTheirConnection(error: unknown): string | undefined {
  if (!isApiError(error) || error.offline) return undefined
  const { serverFault } = textsNow().shared.state
  if (!error.problem) return serverFault
  return isBecause(error, "database-away", "database-full", "server-waking")
    ? problemMessage(error, serverFault)
    : undefined
}

/**
 * The reader may not do this, or can't even see it any more. A 404 with a reason of its own is something else: they
 * have access, and only the person, song or rehearsal is gone.
 */
export function isRefusal(error: unknown): boolean {
  if (!isApiError(error)) return false
  const reason = error.problem?.reason ?? "not-found"
  return (
    error.status === 403 || (error.status === 404 && reason === "not-found")
  )
}

/** These stay as they are for days, also when somebody tries again. */
const NOT_SOON = [
  "database-full",
  "pictures/large-paused",
  "pictures/paused",
] as const

/** Can the same request go through in a moment? No signal, a fault or too many tries pass; a no of the server does not. */
export function mayWorkLater(error: unknown): boolean {
  if (isBecause(error, ...NOT_SOON)) return false
  if (!isApiError(error) || typeof error.status !== "number") return true
  return error.status >= 500 || error.status === 429
}

/** The message of a schema, of the server or of the form itself, in the reader's language. */
export function fieldMessage(t: Texts, message: string): string {
  const because = readWhy(message)
  return because
    ? (inWords(t.problems, because) ?? t.problems["field/wrong"])
    : message
}

/** `body.parts.2.name` → `parts.2.name`; `query.from` → `from`. Show the messages with <FieldError> or fieldMessage. */
export function fieldErrors(error: unknown): Record<string, string> {
  const problem = problemOf(error)
  const out: Record<string, string> = {}
  for (const { path, message, reason, values } of problem?.errors ?? []) {
    const key = path.replace(/^(body|query)\./, "")
    if (!(key in out))
      out[key] = reason ? asMessage({ reason, values }) : message
  }
  return out
}

/** Pushes server field errors into a react-hook-form instance. */
export function applyFieldErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  error: unknown
) {
  for (const [name, message] of Object.entries(fieldErrors(error))) {
    setError(name as Path<T>, { type: "server", message })
  }
}

export function isConflict(error: unknown): boolean {
  if (isApiError(error)) {
    return (
      error.status === 409 && error.problem?.code === "conflict/stale-version"
    )
  }
  return isProblemDto(error) && error.code === "conflict/stale-version"
}

export function isNotFound(error: unknown): boolean {
  if (isApiError(error)) return error.status === 404
  return isProblemDto(error) && error.status === 404
}

/** Somebody else put the song in the lineup first. */
export const isAlreadyInLineup = (error: unknown): boolean =>
  problemOf(error)?.code === "song/already-finalized"

const DUPLICATE_CODES = new Set<string>([
  "song/duplicate",
  "rehearsal/duplicate",
  "space/duplicate-name",
  "section/duplicate-name",
  "conflict/duplicate",
])

export function isDuplicate(error: unknown): boolean {
  const problem = problemOf(error)
  return problem !== null && DUPLICATE_CODES.has(problem.code)
}
