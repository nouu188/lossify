import { useState } from "react"

import type { SpaceMemberDto } from "@/contracts/api"
import type { PeopleOrder } from "@/features/ui-preferences/ui-preferences-slice"

/**
 * Everybody, by name or by how many songs they are on. Worked out again only when the choice changes or somebody comes
 * or goes: a list that sorts itself while people are shared out would move under the finger.
 */
export function useSteadyOrder(
  people: SpaceMemberDto[],
  order: PeopleOrder,
  /** Null while not known. */
  songsOf: ((memberId: string) => number) | null
): SpaceMemberDto[] {
  const ids = people.map((p) => p.memberId)
  const key = [order, songsOf !== null, ...ids].join()
  const [steady, setSteady] = useState({ key: "", ids })
  if (steady.key !== key)
    setSteady({
      key,
      ids:
        order === "songs" && songsOf
          ? // The people come by name, and that stays among those with as many songs.
            [...ids].sort((a, b) => songsOf(b) - songsOf(a))
          : ids,
    })
  const place = new Map(steady.ids.map((id, i) => [id, i]))
  return [...people].sort(
    (a, b) => (place.get(a.memberId) ?? 0) - (place.get(b.memberId) ?? 0)
  )
}
