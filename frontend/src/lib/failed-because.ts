import { isApiError, isConflict, problemMessage } from "@/lib/problem"

/**
 * What did not work, and why. Another conflict says nothing new, and what the server says about fields is about a form, so
 * then `what` stands alone.
 */
export function failedBecause(what: string, error: unknown): string {
  const hasReason =
    isApiError(error) &&
    !isConflict(error) &&
    (error.offline || [403, 404, 409, 429].includes(Number(error.status)))
  return hasReason ? `${what} ${problemMessage(error, "")}`.trim() : what
}
