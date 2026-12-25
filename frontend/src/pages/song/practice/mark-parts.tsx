import { Trash2 } from "lucide-react"
import { useState } from "react"

import { songsApi, useSetCuesMutation } from "@/app/api/endpoints/songs"
import { useAppStore } from "@/app/hooks"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { SetCuesInput, SongCue, SongDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { formatLength } from "@/lib/duration"
import { notify } from "@/lib/notify"
import { nextPartName } from "@/pages/song/practice/loop"
import { useTexts } from "@/texts"

/** Names the spot being played, and lists what is marked so far. Saved for everyone in the show. */
export function MarkParts({ song, now }: { song: SongDto; now: () => number }) {
  const { practice } = useTexts("show")
  const [setCues, { isLoading }] = useSetCuesMutation()
  const [name, setName] = useState("")
  const store = useAppStore()

  const save = async (cues: SetCuesInput["cues"]) => {
    try {
      await setCues({
        sid: song.spaceId,
        songId: song.id,
        body: { cues },
      }).unwrap()
      return true
    } catch (error) {
      notify.failed(error, practice.partsNotSaved)
      return false
    }
  }
  const mark = (label: string) => {
    const atSec = Math.round(now() * 10) / 10
    void save(
      [...song.cues, { label: nextPartName(label, song.cues), atSec }].sort(
        (a, b) => a.atSec - b.atSec
      )
    )
  }
  const remove = async (cue: SongCue) => {
    if (!(await save(song.cues.filter((c) => c.id !== cue.id)))) return
    notify.undo(practice.removedPart({ part: cue.label }), () => {
      // Read again: others may have marked parts since, and this panel may be closed.
      const songs = songsApi.endpoints.listSongs.select(song.spaceId)(
        store.getState()
      ).data
      const cues = songs?.find((s) => s.id === song.id)?.cues ?? song.cues
      void save([...cues.filter((c) => c.id !== cue.id), cue])
    })
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl bg-[color-mix(in_srgb,var(--ink),black_12%)] p-4 @max-[16rem]:p-2">
      <p className="text-sm">
        {practice.markHere({
          strong: (words) => <span className="font-semibold">{words}</span>,
        })}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {practice.partNames.map((part) => (
          <Button
            key={part}
            variant="ink-outline"
            size="sm"
            disabled={isLoading}
            onClick={() => mark(part)}
          >
            {part}
          </Button>
        ))}
        <form
          className="flex max-w-full gap-1.5 @max-[16rem]:flex-wrap"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name.trim()) return
            mark(name.trim())
            setName("")
          }}
        >
          <Input
            aria-label={practice.otherName}
            placeholder={practice.otherName}
            value={name}
            maxLength={LIMITS.cueLabelMax}
            onChange={(event) => setName(event.target.value)}
            className="h-8 w-36 min-w-0 text-foreground pointer-coarse:h-11"
          />
          {name.trim() && (
            <Button type="submit" variant="ink" size="sm">
              {practice.addPart}
            </Button>
          )}
        </form>
      </div>
      {song.cues.length > 0 && (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-8 sm:grid-cols-2">
          {song.cues.map((cue) => (
            <li
              key={cue.id}
              className="flex items-center gap-3 text-sm @max-[16rem]:gap-1"
            >
              <span className="w-10 text-right @max-[16rem]:w-auto">
                {formatLength(cue.atSec)}
              </span>
              <span className="min-w-0 flex-1 font-semibold wrap-anywhere">
                {cue.label}
              </span>
              <Button
                variant="ink-ghost"
                size="icon-sm"
                aria-label={practice.removePart({
                  part: cue.label,
                  time: formatLength(cue.atSec),
                })}
                disabled={isLoading}
                onClick={() => void remove(cue)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
