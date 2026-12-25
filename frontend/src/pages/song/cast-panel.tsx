import { useState } from "react"

import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { sameName } from "@/contracts/logic"
import { AddPartMenu } from "@/pages/song/edit/add-part-menu"
import { useCast } from "@/pages/song/edit/use-cast"
import { PartLine } from "@/pages/song/part-line"
import { useTexts } from "@/texts"

/** Who plays what in this song, and how far each of them is. Show admins change people right here. */
export function CastPanel({
  song,
  songs,
  members,
  clubParts,
  meId,
  canManage,
  inSheet = false,
  startAt,
  isOver = false,
}: {
  song: SongDto
  /** The show's lineup: how many songs somebody is on already. */
  songs: SongDto[]
  members: SpaceMemberDto[]
  clubParts: string[]
  meId: string | null
  canManage: boolean
  /** Opened to fill places: the empty ones come first, and the title above says what this is. */
  inSheet?: boolean
  /** The empty part to begin with. */
  startAt?: string
  /** The show has been played. */
  isOver?: boolean
}) {
  const t = useTexts("show")
  const cast = useCast()
  // Decided once: a line stays where it is when it gets its person.
  const [filled] = useState(
    () =>
      new Set(song.parts.filter((p) => p.memberIds.length > 0).map((p) => p.id))
  )
  const parts = inSheet
    ? [
        ...song.parts.filter((p) => !filled.has(p.id)),
        ...song.parts.filter((p) => filled.has(p.id)),
      ]
    : song.parts

  return (
    <section className="@container">
      <h2 className={inSheet ? "sr-only" : "font-poster text-section"}>
        {t.music.cast}
      </h2>
      {parts.length === 0 && (
        <p className="mt-2 text-muted-foreground">
          {isOver ? t.song.cast.emptyOver : t.song.cast.empty}
        </p>
      )}
      <dl className="mt-1 divide-y divide-border/60 @xs:grid @xs:grid-cols-[fit-content(7rem)_minmax(0,1fr)_auto] @xs:gap-x-4">
        {parts.map((part) => (
          <PartLine
            key={part.id}
            song={song}
            part={part}
            members={members}
            songs={songs}
            meId={meId}
            canManage={canManage}
            inSheet={inSheet}
            isOver={isOver}
            autoFocus={startAt !== undefined && sameName(part.name, startAt)}
          />
        ))}
      </dl>
      {canManage && (
        <div className="mt-2">
          <AddPartMenu
            clubParts={clubParts}
            usedParts={song.parts.map((p) => p.name)}
            onAdd={(name) => void cast(song, name, [])}
          />
        </div>
      )}
    </section>
  )
}
