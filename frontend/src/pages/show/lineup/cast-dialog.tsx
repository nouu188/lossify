import { useEffect, useMemo, useRef, useState } from "react"

import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import type { SongDto, SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { partsOfMember } from "@/contracts/logic"
import { lineupSongs } from "@/lib/lineup-songs"
import { isSecondClick } from "@/lib/second-click"
import { openParts } from "@/pages/show/lineup/cast"
import { ReplacePanel } from "@/pages/show/lineup/replace-panel"
import { newOnParts, takeovers } from "@/pages/show/takeovers"
import { TellThem } from "@/pages/show/tell-them"
import { CastPanel } from "@/pages/song/cast-panel"
import { useTexts } from "@/texts"

export interface Casting {
  /** One after the other. */
  songIds: string[]
  /** Where to begin in the first song. Otherwise at its first empty part. */
  part?: string
  /** Somebody who gives their parts in the song away. */
  instead?: SpaceMemberDto
}

/**
 * Who plays what, on top of the lineup or the people, so a whole show can be cast without leaving it (show admins).
 * It ends with a text for everybody who is new on a part.
 */
export function CastDialog({
  casting: { songIds, part, instead },
  space,
  songs,
  onClose,
  fallbackFocus,
  ...cast
}: {
  casting: Casting
  space: SpaceDto
  /** All songs of the show. */
  songs: SongDto[]
  members: SpaceMemberDto[]
  clubParts: string[]
  meId: string | null
  onClose: () => void
  /** Where the focus goes when the change took away the row that opened this. */
  fallbackFocus?: () => HTMLElement | null
}) {
  const t = useTexts("show")
  const words = t.lineup.cast
  // Decided when the sheet opens: a song that is complete stays where it is, and one that is deleted has a name.
  const [before] = useState(songs)
  const [at, setAt] = useState(songIds[0])
  const [step, setStep] = useState<"replace" | "cast" | "tell">(
    instead ? "replace" : "cast"
  )
  const title = useRef<HTMLSpanElement>(null)
  const lineup = useMemo(
    () => lineupSongs(space.lineup, songs),
    [songs, space.lineup]
  )

  const song = songs.find((s) => s.id === at)
  const here = songIds.filter(
    (id) => id === at || songs.some((s) => s.id === id)
  )
  const index = here.indexOf(at)
  const next = here.at(index + 1)
  const news = takeovers(newOnParts(songIds, before, songs)).filter(
    ({ memberId }) => memberId !== cast.meId
  )
  const tellsHere = !next && !!song && openParts(song.parts).length === 0

  const heading =
    step === "tell"
      ? words.tellThem
      : !song
        ? words.gone({ song: before.find((s) => s.id === at)?.title })
        : step === "replace" && instead
          ? words.instead({ name: instead.name })
          : song.title

  // The button with the focus may go with what it was for.
  useEffect(() => {
    const dialog = title.current?.closest('[role="dialog"]')
    if (dialog && !dialog.contains(document.activeElement))
      title.current?.focus()
  }, [heading])

  const tell = (
    <TellThem takeovers={news} members={cast.members} space={space} />
  )
  const done = () =>
    news.length > 0 && step === "cast" && !tellsHere
      ? setStep("tell")
      : onClose()

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      fallbackFocus={fallbackFocus}
      step={`${step} ${at}`}
      title={
        <span ref={title} tabIndex={-1} className="outline-none">
          {heading}
        </span>
      }
      description={
        step === "tell"
          ? words.tellThemWhy
          : step === "replace" && instead && song
            ? words.theirParts({
                parts: partsOfMember(song.parts, instead.memberId),
                song: song.title,
              })
            : index === 0 && song
              ? words.howTo
              : undefined
      }
      footer={
        step === "replace" && song ? (
          <>
            <Button variant="outline" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button variant="outline" onClick={() => setStep("cast")}>
              {words.wholeSong}
            </Button>
          </>
        ) : (
          <>
            {step === "cast" && songIds.length > 1 && (
              <p className="text-sm text-muted-foreground max-sm:order-last max-sm:basis-full max-sm:text-center sm:mr-auto sm:self-center">
                {words.step({ n: index + 1, of: here.length })}
              </p>
            )}
            <Button
              variant={step === "cast" && next ? "outline" : "default"}
              data-places-done={next ? undefined : ""}
              onClick={done}
            >
              {t.common.done}
            </Button>
            {step === "cast" && next && (
              <Button
                data-places-done=""
                onClick={(event) => {
                  if (!isSecondClick(event)) setAt(next)
                }}
              >
                {t.music.nextSong}
              </Button>
            )}
          </>
        )
      }
      // The press that closes a list of people would close the dialog under it too.
      disablePointerDismissal
    >
      <LiveRegion
        message={
          !song
            ? heading
            : index > 0
              ? words.stepSpoken({
                  n: index + 1,
                  of: here.length,
                  song: song.title,
                })
              : ""
        }
      />
      {step === "tell" ? (
        news.length > 0 ? (
          tell
        ) : (
          <p>{words.nobodyNew}</p>
        )
      ) : !song ? (
        <p className="text-pretty">
          {words.goneWhy({ hasNext: next !== undefined })}
        </p>
      ) : step === "replace" && instead ? (
        <ReplacePanel
          song={song}
          person={instead}
          songs={lineup}
          members={cast.members}
          meId={cast.meId}
          onGiven={onClose}
        />
      ) : (
        <>
          <CastPanel
            key={song.id}
            song={song}
            songs={lineup}
            startAt={
              (song.id === songIds[0] && part) || openParts(song.parts)[0]
            }
            canManage
            inSheet
            {...cast}
          />
          {tellsHere && news.length > 0 && (
            <section className="mt-5">
              <h3 className="text-base font-semibold">{words.tellThem}</h3>
              {tell}
            </section>
          )}
        </>
      )}
    </ResponsiveDialog>
  )
}
