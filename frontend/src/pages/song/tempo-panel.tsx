import { Play } from "lucide-react"
import type { RefObject } from "react"

import { TempoMark } from "@/components/shared/tempo-mark"
import { Button } from "@/components/ui/button"
import type { SongDto } from "@/contracts/api"
import { KeepTempo } from "@/pages/song/keep-tempo"
import { Metronome, type MetronomeControl } from "@/pages/song/metronome"
import type { TriedPace } from "@/pages/song/use-tried-pace"
import { useTexts } from "@/texts"

/** How fast we play it, and a metronome to hear that, try another tempo and find a missing one. */
export function TempoPanel({
  song,
  canSave,
  tried,
  metronome,
  onTap,
  onSound,
  onTapAlong,
}: {
  song: SongDto
  canSave: boolean
  tried: TriedPace
  metronome: RefObject<MetronomeControl | null>
  onTap: (tempo: number) => void
  onSound: () => void
  /** Plays the recording, with its own button to tap along. Left out when there is none that can. */
  onTapAlong?: () => void
}) {
  const t = useTexts("show")
  const words = t.song.tempo
  const unknown = song.tempo === null
  const { pace, changed } = tried
  /** What the show has in place of what was changed. */
  const old = {
    ...(changed?.tempo && song.tempo && { tempo: song.tempo }),
    ...(changed?.meter && { meter: song.meter }),
  }
  const hasOld = Boolean(old.tempo || old.meter)
  const focusStart = () => metronome.current?.focus()

  return (
    <section>
      <h2 className="font-poster text-section">{t.music.tempo}</h2>
      <Metronome
        ref={metronome}
        pace={pace}
        tapFirst={unknown}
        onChange={tried.change}
        onTap={onTap}
        onSound={onSound}
      >
        <TempoMark
          tempo={song.tempo}
          meter={song.meter}
          className="flex-wrap text-[min(3rem,15vw)] leading-[1.1] font-semibold"
        />
        {unknown && (
          <p className="max-w-prose basis-full text-pretty text-muted-foreground">
            {onTapAlong
              ? words.unknownTapHere
              : song.recordingUrl
                ? words.unknownWithRecording
                : words.unknown}
          </p>
        )}
        {unknown && onTapAlong && (
          <Button variant="outline" onClick={onTapAlong}>
            <Play data-icon="inline-start" aria-hidden="true" />
            {words.playAndTap}
          </Button>
        )}
      </Metronome>
      {changed && (
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
          {hasOld && <p className="text-pretty">{words.showPlays(old)}</p>}
          {/* Who only practises at another tempo needs no advice. */}
          {(canSave || !hasOld) && (
            <KeepTempo
              song={song}
              changed={changed}
              canSave={canSave}
              variant="outline"
              onKept={focusStart}
            />
          )}
          <Button
            variant="ghost"
            onClick={() => {
              tried.reset()
              focusStart()
            }}
          >
            {hasOld ? words.backTo(old) : t.common.undo}
          </Button>
        </div>
      )}
    </section>
  )
}
