import { z } from "zod"

export interface ParsedEmails {
  /** Lowercased, unique, valid addresses in the order pasted. */
  valid: string[]
  /** Tokens that are not addresses, unique, in the order pasted. */
  invalid: string[]
}

const emailSchema = z.email()

/** Splits on commas, semicolons, spaces and line breaks. */
export function parseEmails(input: string): ParsedEmails {
  const valid: string[] = []
  const invalid: string[] = []
  const seen = new Set<string>()
  for (const raw of input.split(/[\s,;]+/)) {
    const token = raw.trim().toLowerCase()
    if (token === "" || seen.has(token)) continue
    seen.add(token)
    if (emailSchema.safeParse(token).success) valid.push(token)
    else invalid.push(raw.trim())
  }
  return { valid, invalid }
}

/** Without the last word, as long as nothing follows it. */
export const finishedWords = (input: string) => input.replace(/[^\s,;]+$/, "")
