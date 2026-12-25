import type {
  Cover,
  CreateSongInput,
  SongDto,
  SongSearchDto,
  TrackDto,
} from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { coverFor, songDedupeKey } from "@/contracts/logic"
import type { TextsOf } from "@/texts/packs"

type Words = TextsOf<"show">["ideas"]["search"]

export type SongFields = Omit<CreateSongInput, "sectionId">

export const EMPTY_SONG: SongFields = {
  title: "",
  artist: "",
  recordingUrl: null,
  durationSec: null,
  recordingTone: null,
  chartUrl: null,
  tone: null,
  toneChange: null,
  tempo: null,
  meter: null,
  notes: "",
}

/** One line a person can choose while looking for a song. */
export interface SongOption {
  id: string
  title: string
  detail: string
  /** The cover this song will get. Left out for the line that takes the typed text as it is. */
  cover?: Cover
  /** What we already know about the song, to fill the form with. */
  song: Partial<SongFields>
  /** This show already has the song: choosing it opens it. */
  existingId?: string
}

export interface OptionGroup {
  label: string
  items: SongOption[]
}

const WEB_LINK = /(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}\/\S+/i

/** The link in what someone pasted. Share buttons add words around it, or leave out the https. */
export function findLink(text: string): string | null {
  const link = WEB_LINK.exec(text)?.[0]
  if (!link) return null
  return /^https?:/i.test(link) ? link : `https://${link}`
}

/** Always on offer, so a song can be added without any search result. */
export function typedOption(
  words: Words,
  text: string,
  link: string | null
): SongOption {
  return link
    ? {
        id: "typed",
        title: words.useLink,
        detail: words.useLinkWhy,
        song: { recordingUrl: link },
      }
    : {
        id: "typed",
        title: words.useText({ text }),
        detail: words.useTextWhy,
        song: { title: text.slice(0, LIMITS.titleMax) },
      }
}

export const trackFields = ({
  title,
  artist,
  durationSec,
  recordingUrl,
}: TrackDto) => ({
  title,
  artist,
  durationSec,
  recordingUrl,
})

/** Club songs first, then the catalogue without the songs the club list already shows. */
export function groupResults(
  words: Words,
  { club, catalog }: SongSearchDto,
  showSongs: SongDto[]
): OptionGroup[] {
  const key = (track: TrackDto) => songDedupeKey(track.title, track.artist)
  const inShow = new Map(
    showSongs.map((song) => [songDedupeKey(song.title, song.artist), song.id])
  )
  const inClub = new Set(club.map(key))

  const option = (
    track: TrackDto,
    from: string,
    song: Partial<SongFields>
  ): SongOption => {
    const existingId = inShow.get(key(track))
    return {
      id: `${from}|${key(track)}`,
      title: track.title,
      detail: existingId
        ? words.alreadyHere(track)
        : [track.artist, from].filter(Boolean).join(", "),
      cover: coverFor(key(track)),
      song,
      existingId,
    }
  }

  return [
    {
      label: words.fromClub,
      items: club.map((track) =>
        option(track, track.spaceName, {
          ...trackFields(track),
          tone: track.tone,
          toneChange: track.toneChange,
          tempo: track.tempo,
          meter: track.meter,
          recordingTone: track.recordingTone,
          chartUrl: track.chartUrl,
        })
      ),
    },
    {
      label: words.fromCatalogue,
      items: catalog
        .filter((track) => !inClub.has(key(track)))
        .map((track) => option(track, "", trackFields(track))),
    },
  ].filter((group) => group.items.length > 0)
}
