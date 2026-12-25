import { useMemo } from "react"

import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import { useBackstage } from "@/features/backstage/use-backstage"
import { useFormat } from "@/hooks/use-format"
import { backstageDays } from "@/pages/show/pictures/backstage-days"
import type { Picture } from "@/pages/show/pictures/use-album-pictures"

export type BackstageOnly = "kept" | undefined
const NONE: never[] = []

/** The album "Backstage" by days: the same order for the squares and for the dock. */
export function useBackstageAlbum(
  spaceId: string,
  { only, skip = false }: { only?: BackstageOnly; skip?: boolean } = {}
) {
  const { timeZone } = useFormat()
  const backstage = useBackstage(spaceId, { skip })
  const eventAt = useGetSpaceQuery(spaceId, { skip }).data?.eventAt
  // Only for the names of the days. They come a moment later without moving anything.
  const { data: rehearsals = NONE } = useListRehearsalsQuery(spaceId, { skip })
  const { pictures } = backstage

  const days = useMemo(() => {
    if (!eventAt) return NONE
    const shown =
      only === "kept" ? pictures.filter(({ isKept }) => isKept) : pictures
    const groups = backstageDays(shown, { rehearsals, eventAt, timeZone })
    return groups.map((day, i) => ({
      ...day,
      /** How many come before this day. */
      before: groups
        .slice(0, i)
        .reduce((sum, { pictures }) => sum + pictures.length, 0),
      pictures: day.pictures.map((one): Picture => ({
        driveId: one.id,
        resourceKey: null,
        backstage: one,
      })),
    }))
  }, [pictures, only, rehearsals, eventAt, timeZone])
  const inOrder = useMemo(() => days.flatMap((day) => day.pictures), [days])
  return { ...backstage, days, inOrder }
}
