import type { SpaceDto } from "@/contracts/api"
import { takeovers, type PartOfSong } from "@/pages/show/takeovers"
import { TellThem } from "@/pages/show/tell-them"
import type { CastPeople } from "@/pages/song/edit/cast-picker"
import { PartLine } from "@/pages/song/part-line"
import { useTexts } from "@/texts"

/** The places somebody left empty, each with the people who could take over, then a text for everybody who did. */
export function FillPlaces({
  places,
  space,
  ...people
}: CastPeople & {
  places: PartOfSong[]
  space: Pick<SpaceDto, "id" | "name">
}) {
  const t = useTexts("show")
  const newPeople = takeovers(places)
  return (
    <section className="@container">
      <dl className="divide-y divide-border/60">
        {places.map(({ song, part }) => (
          <PartLine
            key={part.id}
            song={song}
            part={part}
            canManage
            inSheet
            showSong
            {...people}
          />
        ))}
      </dl>
      {newPeople.length > 0 && (
        <>
          <h3 className="mt-5 text-base font-semibold">{t.people.tellThem}</h3>
          <TellThem
            takeovers={newPeople}
            members={people.members}
            space={space}
          />
        </>
      )}
    </section>
  )
}
