import { LIMITS } from "@/contracts/constants"
import { normalizeText, sameName } from "@/contracts/logic"
import type { TextsOf } from "@/texts/packs"

/** Why `name` can't join the club's parts, or null. `current` is the part being renamed. */
export function partNameProblem(
  { settings }: TextsOf<"club">,
  name: string,
  parts: string[],
  current?: string
): string | null {
  const t = settings.parts
  if (name.trim() === "") return t.missing
  if (name.trim().length > LIMITS.partNameMax)
    return t.tooLong({ max: LIMITS.partNameMax })
  if (parts.some((p) => p !== current && sameName(p, name)))
    return t.twice({ part: name.trim() })
  if (current === undefined && parts.length >= LIMITS.clubParts)
    return t.full({ max: LIMITS.clubParts })
  return null
}

/** Moves the part at `from` to `to`. Out of range: unchanged. */
export function movePart(parts: string[], from: number, to: number): string[] {
  if (from === to || !(from in parts) || !(to in parts)) return parts
  const next = parts.toSpliced(from, 1)
  return next.toSpliced(to, 0, parts[from])
}

/** How many people say they can play it. */
export function playersOf(
  part: string,
  members: { capabilities: string[] }[]
): number {
  return members.filter((m) =>
    m.capabilities.some((c) => normalizeText(c) === normalizeText(part))
  ).length
}
