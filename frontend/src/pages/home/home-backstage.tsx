import type { Cover, HomeBackstageDto } from "@/contracts/api"
import { BackstageRow } from "@/features/backstage/backstage-row"

/** The row "Backstage" under the poster. It has the name of its show when the poster is about another one. */
export function HomeBackstage({
  about,
  shows,
  posterOf,
  className,
}: {
  about: HomeBackstageDto | null
  shows: readonly { id: string; name: string; cover: Cover }[]
  posterOf: string | undefined
  className?: string
}) {
  const show = shows.find(({ id }) => id === about?.spaceId)
  if (!about || !show) return null
  return (
    <BackstageRow
      about={about}
      showName={show.id === posterOf ? null : show.name}
      ink={show.cover.ink}
      isNow={about.isNow}
      className={className}
    />
  )
}
