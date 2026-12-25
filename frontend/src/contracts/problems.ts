import type { FieldName, ProblemWords } from "./problem-words"

/**
 * Why something was refused: the server sends the reason and its values, the page writes the sentence in the language
 * of whoever reads it.
 * Canonical copy: <repo>/contracts/problems.ts, synced by scripts/sync-contracts.sh.
 */

export type { FieldName, ProblemWords }
export type ProblemReason = keyof ProblemWords
type ValuesOf<R extends ProblemReason> = ProblemWords[R] extends (
  values: infer V
) => string
  ? V
  : undefined

/** Nothing more for a reason without values. */
type Rest<R extends ProblemReason> =
  ValuesOf<R> extends undefined ? [] : [ValuesOf<R>]

export interface Because {
  reason: ProblemReason
  /** What the sentence needs: a name, a limit, a day. Never a finished text. */
  values?: Record<string, string | number | boolean | null>
}

/** because("club/max-people", { max: 500 }): TypeScript knows which values a reason needs. */
export const because = <R extends ProblemReason>(
  reason: R,
  ...[values]: Rest<R>
): Because =>
  values === undefined
    ? { reason }
    : { reason, values: values as unknown as Because["values"] }

/** null for a reason this version does not know: a server that is newer than the page that is open. */
export function inWords(
  words: ProblemWords,
  { reason, values }: Because
): string | null {
  const word = Object.hasOwn(words, reason) ? words[reason] : null
  return typeof word === "function"
    ? (word as (values: unknown) => string)(values ?? {})
    : word
}

/**
 * zod and react-hook-form carry a message as one string. This is that string for a reason, so nothing between the
 * schema and the field has to know about languages. Whoever shows or logs such a message opens it with readWhy.
 */
export const asMessage = ({ reason, values }: Because): string => JSON.stringify({ reason, values })

/** The message of a schema or of a form's own rule: { error: why("field/missing", { field: "venue" }) } */
export const why = <R extends ProblemReason>(reason: R, ...values: Rest<R>): string =>
  asMessage(because(reason, ...values))

/** null when it is an ordinary text. */
export function readWhy(message: string): Because | null {
  if (!message.startsWith('{"reason":')) return null
  try {
    return JSON.parse(message) as Because
  } catch {
    return null
  }
}
