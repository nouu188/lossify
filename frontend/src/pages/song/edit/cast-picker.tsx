import type { ReactElement, ReactNode } from "react"

import type { SongDto, SongPart, SpaceMemberDto } from "@/contracts/api"
import { PeoplePicker } from "@/pages/song/edit/people-picker"
import {
  findPart,
  useCast,
  useCastNewcomer,
  useRemovePart,
  type WantedPart,
} from "@/pages/song/edit/use-cast"

/** The people of the show, for everything that puts them on songs. */
export interface CastPeople {
  members: SpaceMemberDto[]
  /** The show's lineup: how many songs somebody is on already. */
  songs: SongDto[]
  meId: string | null
  /** Somebody who was just taken out of the show: not offered for the places they left. */
  without?: string
}

/**
 * Chooses who is on one part of a song: with one tap while nobody is, else with ticks that are saved when it closes. Also
 * the way to remove the part from the song, if the song has it.
 */
export function CastPicker({
  song,
  part,
  sameParts,
  instead,
  onChoose,
  onRemove,
  trigger,
  children,
  ...people
}: CastPeople & {
  song: SongDto
  /** Also one the song does not have yet. */
  part: WantedPart
  /** Where one place stands for several parts of the song: all of them, and they are removed together. */
  sameParts?: SongPart[]
  /** Somebody who gives the part away: they are off it as soon as somebody else is chosen. */
  instead?: string
  /** Called just before the choice is saved. */
  onChoose?: () => void
  /** Called just before the part is removed. */
  onRemove?: () => void
  trigger: ReactElement
  /** Content of the trigger. */
  children: ReactNode
}) {
  const cast = useCast()
  const castNewcomer = useCastNewcomer()
  const removePart = useRemovePart()
  const found = findPart(song, part)
  const parts = sameParts ?? (found ? [found] : [])
  const staying = (found?.memberIds ?? []).filter((id) => id !== instead)
  return (
    <PeoplePicker
      trigger={trigger}
      part={typeof part === "string" ? part : part.name}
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
      onRemovePart={
        parts.length > 0
          ? () => {
              onRemove?.()
              void removePart(song, parts)
            }
          : undefined
      }
      songParts={song.parts}
      oneTap
      {...people}
      without={instead ?? people.without}
    >
      {children}
    </PeoplePicker>
  )
}
