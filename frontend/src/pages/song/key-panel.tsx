import { AudioLines, ExternalLink } from "lucide-react"
import { Fragment, useState } from "react"

import { useUpdateMySongMutation } from "@/app/api/endpoints/songs"
import { KeyName } from "@/components/shared/key-name"
import { ToneShift } from "@/components/shared/tone-shift"
import { Button } from "@/components/ui/button"
import type { SongDto } from "@/contracts/api"
import {
  capoFor,
  keyName,
  parseKey,
  semitonesBetween,
  transposeKey,
} from "@/lib/music-key"
import { notify } from "@/lib/notify"
import { playKey } from "@/lib/play-key"
import { youTubeSearch } from "@/lib/providers"
import { useTexts } from "@/texts"

/** Which key we play it in, how that differs from the recording, and the singer's own wish. */
export function KeyPanel({
  song,
  meId,
  nameOf,
}: {
  song: SongDto
  meId: string | null
  nameOf: (id: string) => string | undefined
}) {
  const t = useTexts("show")
  const words = t.song.key
  const key = parseKey(song.tone)
  const shift = semitonesBetween(song.recordingTone, song.tone)
  const capo = capoFor(song.tone)
  const wishes = song.takes.filter(
    (take) =>
      take.tone !== null &&
      take.memberId !== meId &&
      nameOf(take.memberId) !== undefined
  )

  return (
    <section>
      <h2 className="font-poster text-section">{t.music.key}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
        <ToneShift
          from={song.tone}
          to={song.toneChange}
          className="flex-wrap text-5xl"
        />
        {key && (
          <Button
            variant="outline"
            onClick={() => void playKey(key)}
            className="h-auto min-h-10 shrink whitespace-normal pointer-coarse:min-h-11"
          >
            <AudioLines data-icon="inline-start" aria-hidden="true" />
            {words.hear}
          </Button>
        )}
      </div>
      <div className="mt-3 grid max-w-prose gap-1 text-pretty text-muted-foreground">
        {song.recordingUrl && song.recordingTone && shift !== null && (
          <p>
            {shift === 0
              ? words.sameAsRecording
              : words.recordingIn({
                  key: (
                    <KeyName
                      value={song.recordingTone}
                      className="text-foreground"
                    />
                  ),
                  semitones: shift,
                  strong: (text) => (
                    <strong className="font-semibold text-foreground">
                      {text}
                    </strong>
                  ),
                })}
          </p>
        )}
        {capo && (
          <p>
            {words.capo({
              fret: capo.fret,
              shape: <KeyName value={capo.shape} className="text-foreground" />,
            })}
          </p>
        )}
      </div>
      {meId && <MyKey song={song} meId={meId} />}
      {wishes.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          {words.others({
            keys: wishes.map((take, i) => (
              <Fragment key={take.memberId}>
                {i > 0 && ", "}
                {nameOf(take.memberId)}{" "}
                <KeyName value={take.tone ?? ""} className="text-foreground" />
              </Fragment>
            )),
          })}
        </p>
      )}
    </section>
  )
}

/** Try the song a little higher or lower, then tell the show which key suits you. */
function MyKey({ song, meId }: { song: SongDto; meId: string }) {
  const t = useTexts("show")
  const words = t.song.key
  const [save, { isLoading }] = useUpdateMySongMutation()
  const saved = song.takes.find((take) => take.memberId === meId)?.tone ?? null
  const base = parseKey(saved ?? song.tone ?? song.recordingTone)
  const [trying, setTrying] = useState<string | null>(null)
  if (!base) return null

  const current = trying ?? keyName(base)
  // eslint-disable-next-line texts/no-untranslated -- what YouTube looks for, never shown
  const karaoke = `${song.title} karaoke ${current}`
  const move = (by: number) => {
    const next = transposeKey(parseKey(current) ?? base, by)
    setTrying(keyName(next))
    void playKey(next)
  }
  const store = async (tone: string | null) => {
    try {
      await save({
        sid: song.spaceId,
        songId: song.id,
        memberId: meId,
        body: { tone },
      }).unwrap()
      setTrying(null)
      notify.success(tone ? words.saved({ key: tone }) : words.removed)
    } catch (error) {
      notify.failed(error, words.failed)
    }
  }

  return (
    <div className="mt-5 rounded-xl bg-muted p-4">
      <p className="font-semibold">{saved ? words.yours : words.findYours}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => move(-1)}>
          {words.lower}
        </Button>
        <span className="min-w-14 text-center text-2xl" aria-live="polite">
          <KeyName value={current} />
        </span>
        <Button variant="outline" onClick={() => move(1)}>
          {words.higher}
        </Button>
        {current !== saved && trying !== null && (
          <Button disabled={isLoading} onClick={() => void store(current)}>
            {words.suitsMe}
          </Button>
        )}
        {saved && trying === null && (
          <Button
            variant="ghost"
            disabled={isLoading}
            onClick={() => void store(null)}
          >
            {t.common.remove}
          </Button>
        )}
      </div>
      <a
        href={youTubeSearch(karaoke)}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-text underline-offset-4 hover:underline pointer-coarse:min-h-11"
      >
        <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
        {words.karaoke}
      </a>
    </div>
  )
}
