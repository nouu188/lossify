import { Trash2, UserRoundPen, UserRoundPlus } from "lucide-react"
import { useRef, useState } from "react"

import { songsApi, useSetCuesMutation } from "@/app/api/endpoints/songs"
import { useAppStore } from "@/app/hooks"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type {
  SetCuesInput,
  SongCue,
  SongDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { formatLength } from "@/lib/duration"
import { shortNames } from "@/lib/names"
import { notify } from "@/lib/notify"
import { isSecondClick } from "@/lib/second-click"
import { PeoplePicker } from "@/pages/song/edit/people-picker"
import { nextPartName } from "@/pages/song/practice/loop"
import { useTexts } from "@/texts"

/** Names the spot being played, and lists what is marked so far with who sings it. Saved for everyone in the show. */
export function MarkParts({
  song,
  members,
  meId,
  now,
}: {
  song: SongDto
  members: SpaceMemberDto[]
  meId: string | null
  /** null while no recording is open: then there is no spot to name. */
  now: (() => number) | null
}) {
  const t = useTexts("show")
  const { practice } = t
  const [setCues] = useSetCuesMutation()
  const [name, setName] = useState("")
  const store = useAppStore()
  const saving = useRef<Promise<unknown>>(Promise.resolve())

  /**
   * The server keeps the whole list, so a change goes on top of the newest one: others mark parts too, and somebody who
   * shares out two parts in a row must not lose the first. That is also why they are sent one after the other.
   */
  const change = (edit: (cues: SongCue[]) => SetCuesInput["cues"]) => {
    const saved = saving.current.then(async () => {
      const songs = songsApi.endpoints.listSongs.select(song.spaceId)(
        store.getState()
      ).data
      const cues = songs?.find((s) => s.id === song.id)?.cues ?? song.cues
      try {
        await setCues({
          sid: song.spaceId,
          songId: song.id,
          body: { cues: edit(cues) },
        }).unwrap()
        return true
      } catch (error) {
        notify.failed(error, practice.partsNotSaved)
        return false
      }
    })
    saving.current = saved
    return saved
  }
  const mark = (label: string) => {
    if (!now) return
    const atSec = Math.round(now() * 10) / 10
    void change((cues) =>
      [...cues, { label: nextPartName(label, cues), atSec }].sort(
        (a, b) => a.atSec - b.atSec
      )
    )
  }
  const without = (cues: SongCue[], { id }: SongCue) =>
    cues.filter((c) => c.id !== id)
  const remove = async (cue: SongCue) => {
    if (!(await change((cues) => without(cues, cue)))) return
    notify.undo(
      practice.removedPart({ part: cue.label }),
      () => void change((cues) => [...without(cues, cue), cue])
    )
  }
  const shareOut = (cue: SongCue, memberIds: string[]) =>
    void change((cues) =>
      cues.map((c) => (c.id === cue.id ? { ...c, memberIds } : c))
    )

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl bg-[color-mix(in_srgb,var(--ink),black_12%)] p-4 @max-[16rem]:p-2">
      {now ? (
        <>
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
                onClick={(event) => {
                  if (!isSecondClick(event)) mark(part)
                }}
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
        </>
      ) : (
        <p className="text-sm">{practice.playToMark}</p>
      )}
      {song.cues.length > 0 && (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-8 @2xl:grid-cols-2">
          {song.cues.map((cue) => {
            const isEmpty = cue.memberIds.length === 0
            const spot = { part: cue.label, time: formatLength(cue.atSec) }
            return (
              <li
                key={cue.id}
                className="flex items-center gap-2 text-sm @max-[16rem]:gap-1"
              >
                <span className="mr-1 w-10 shrink-0 text-right @max-[16rem]:w-auto">
                  {spot.time}
                </span>
                <span className="min-w-0 flex-1 wrap-anywhere">
                  <strong className="font-semibold">{cue.label}</strong>{" "}
                  {shortNames(t, members, cue.memberIds, meId).join(", ")}
                </span>
                <PeoplePicker
                  isStretch
                  part={cue.label}
                  value={cue.memberIds}
                  onClose={(ids) => shareOut(cue, ids)}
                  members={members}
                  songs={[]}
                  songParts={song.parts}
                  meId={meId}
                  trigger={
                    <Button
                      variant="ink-ghost"
                      size={isEmpty ? "sm" : "icon-sm"}
                      aria-label={practice.peopleOf({ ...spot, isEmpty })}
                    />
                  }
                >
                  {isEmpty ? (
                    <>
                      <UserRoundPlus
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      <span className="@max-[16rem]:sr-only">
                        {t.common.addPeople}
                      </span>
                    </>
                  ) : (
                    <UserRoundPen aria-hidden="true" />
                  )}
                </PeoplePicker>
                <Button
                  variant="ink-ghost"
                  size="icon-sm"
                  aria-label={practice.removePart(spot)}
                  onClick={(event) => {
                    if (!isSecondClick(event)) void remove(cue)
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
