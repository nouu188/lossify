export interface TimedRehearsal {
  id: string
  spaceId: string
  startsAt: string
  endsAt: string
}

/**
 * Member double-booking across shows (Home). Two rehearsals clash when they
 * are in different shows and their time ranges share a moment. Back-to-back
 * (one ends exactly when the other starts) is not a clash. Overlaps inside a
 * single show are not reported here.
 *
 * Returns, for each rehearsal that clashes, the other-show rehearsals it
 * overlaps. Rehearsals with no clash are absent from the map.
 */
export function findCrossShowOverlaps<T extends TimedRehearsal>(
  rehearsals: readonly T[]
): Map<string, T[]> {
  const result = new Map<string, T[]>()
  for (let i = 0; i < rehearsals.length; i++) {
    for (let j = i + 1; j < rehearsals.length; j++) {
      const a = rehearsals[i]
      const b = rehearsals[j]
      if (a.spaceId === b.spaceId) continue
      if (!overlaps(a, b)) continue
      result.set(a.id, [...(result.get(a.id) ?? []), b])
      result.set(b.id, [...(result.get(b.id) ?? []), a])
    }
  }
  return result
}

function overlaps(a: TimedRehearsal, b: TimedRehearsal): boolean {
  return (
    Date.parse(a.startsAt) < Date.parse(b.endsAt) &&
    Date.parse(b.startsAt) < Date.parse(a.endsAt)
  )
}
