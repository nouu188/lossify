import { useState, type ComponentProps } from "react"

import { showSong, useUpdateSongMutation } from "@/app/api/endpoints/songs"
import { useAppDispatch } from "@/app/hooks"
import { PendingButton } from "@/components/shared/pending-button"
import type { SongDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import type { Pace } from "@/lib/metronome"
import { notify } from "@/lib/notify"
import { isConflict } from "@/lib/problem"
import { cn } from "@/lib/utils"
import { newerSong, toFormValues } from "@/pages/song/edit/song-values"
import { useTexts } from "@/texts"

/** Makes a tempo that somebody tried the one of the show. Whoever can't change the song reads who can. */
export function KeepTempo({
  song,
  changed,
  canSave,
  onKept,
  className,
  ...button
}: {
  song: SongDto
  changed: Partial<Pace>
  canSave: boolean
  /** Saved: this button goes away, so the focus needs another place. */
  onKept: () => void
} & Pick<
  ComponentProps<typeof PendingButton>,
  "variant" | "size" | "className"
>) {
  const t = useTexts("show")
  const words = t.song.tempo
  const format = useFormat()
  const dispatch = useAppDispatch()
  const [updateSong, { isLoading }] = useUpdateSongMutation()
  /** The song after somebody else set another tempo in the meantime. */
  const [theirs, setTheirs] = useState<SongDto | null>(null)

  const save = async (version: SongDto): Promise<void> => {
    try {
      await updateSong({
        sid: song.spaceId,
        songId: song.id,
        body: { ...toFormValues(version), ...changed },
      }).unwrap()
      notify.success(words.saved({ ...changed, song: song.title }))
      onKept()
    } catch (error) {
      const newer = isConflict(error) ? newerSong(error) : null
      if (!newer) return notify.failed(error, words.failed)
      // They changed something else: the tempo goes on top of it.
      if (newer.tempo === version.tempo && newer.meter === version.meter)
        return save(newer)
      dispatch(showSong(song.spaceId, newer))
      setTheirs(newer)
    }
  }

  if (!canSave)
    return <p className="text-pretty">{words.adminCanSave(changed)}</p>
  return (
    <>
      {theirs && (
        <p role="alert" className="basis-full text-pretty">
          {words.changedByOther({
            name: theirs.updatedBy?.name ?? null,
            ago: format.ago(theirs.updatedAt),
            tempo: theirs.tempo,
            meter: theirs.meter,
          })}
        </p>
      )}
      <PendingButton
        {...button}
        pending={isLoading}
        onClick={() => void save(song)}
        className={cn(
          "h-auto min-h-10 max-w-full py-1.5 whitespace-normal",
          className
        )}
      >
        {words.use(changed)}
      </PendingButton>
    </>
  )
}
