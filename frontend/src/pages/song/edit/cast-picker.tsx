import type { ReactElement, ReactNode } from "react"

import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { sameName } from "@/contracts/logic"
import { PeoplePicker } from "@/pages/song/edit/people-picker"
import { useCast, useCastNewcomer } from "@/pages/song/edit/use-cast"

/** The people of the show, for everything that puts them on songs. */
export interface CastPeople {
  members: SpaceMemberDto[]
  /** The show's lineup: how many songs somebody is on already. */
  songs: SongDto[]
  meId: string | null
  /** Somebody who was just taken out of the show: not offered for the places they left. */
  without?: string
}

/** Chooses who is on one part of a song: with one tap while nobody is, else with ticks that are saved when it closes. */
export function CastPicker({
  song,
  part,
  instead,
  onChoose,
  trigger,
  children,
  ...people
}: CastPeople & {
  song: SongDto
  /** A part name, also one the song does not have yet. */
  part: string
  /** Somebody who gives the part away: they are off it as soon as somebody else is chosen. */
  instead?: string
  /** Called just before the choice is saved. */
  onChoose?: () => void
  trigger: ReactElement
  /** Content of the trigger. */
  children: ReactNode
}) {
  const cast = useCast()
  const castNewcomer = useCastNewcomer()
  const onPart = song.parts.find((p) => sameName(p.name, part))?.memberIds ?? []
  const staying = onPart.filter((id) => id !== instead)
  return (
    <PeoplePicker
      trigger={trigger}
      part={part}
      value={staying}
      onClose={(ids) => {
        // Nobody new, so nobody has taken over.
        if (instead && ids.every((id) => staying.includes(id))) return
        onChoose?.()
        void cast(song, part, ids)
      }}
      onNewcomer={(person) => {
        onChoose?.()
        void castNewcomer(song, part, person, staying)
      }}
      songParts={song.parts}
      oneTap
      {...people}
      without={instead ?? people.without}
    >
      {children}
    </PeoplePicker>
  )
}
