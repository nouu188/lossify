import type {
  Cover,
  LineupSection,
  Meter,
  SongDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { ASSUMED_SONG_SEC, lineupNumbers } from "@/contracts/logic"
import type { Texts } from "@/texts"

export interface OrderPerson {
  id: string
  /** null: they have left. The running order is saved on the device, so it must not hold words of one language. */
  name: string | null
}

export const orderNames = (t: Texts, people: OrderPerson[]): string[] =>
  people.map(({ name }) => name ?? t.shared.someoneWhoLeft)

/** A lineup song with names instead of ids: all a sheet of paper or a music stand needs. */
export interface OrderSong {
  id: string
  number: number
  title: string
  artist: string
  cover: Cover
  tone: string | null
  toneChange: string | null
  tempo: number | null
  meter: Meter | null
  durationSec: number | null
  notes: string
  chartUrl: string | null
  /** Only parts with somebody on them. */
  parts: { name: string; people: OrderPerson[] }[]
}

export interface OrderSection {
  id: string
  name: string
  songs: OrderSong[]
}

/** The lineup in the order it is played. Sections without songs are left out. */
export function runningOrder(
  lineup: LineupSection[],
  songs: SongDto[],
  members: Pick<SpaceMemberDto, "memberId" | "name">[]
): OrderSection[] {
  const byId = new Map(songs.map((song) => [song.id, song]))
  const names = new Map(members.map(({ memberId, name }) => [memberId, name]))
  const numbers = lineupNumbers(lineup)

  return lineup
    .map(({ id, name, songIds }) => ({
      id,
      name,
      songs: songIds.flatMap((songId): OrderSong[] => {
        const song = byId.get(songId)
        if (!song) return []
        const {
          title,
          artist,
          cover,
          tone,
          toneChange,
          tempo,
          meter,
          durationSec,
          notes,
          chartUrl,
        } = song
        const parts = song.parts
          .filter((part) => part.memberIds.length > 0)
          .map((part) => ({
            name: part.name,
            people: part.memberIds.map((person) => ({
              id: person,
              name: names.get(person) ?? null,
            })),
          }))
        return [
          {
            id: songId,
            number: numbers[songId],
            title,
            artist,
            cover,
            tone,
            toneChange,
            tempo,
            meter,
            durationSec,
            notes: notes.trim(),
            chartUrl,
            parts,
          },
        ]
      }),
    }))
    .filter((section) => section.songs.length > 0)
}

export interface RunningClock {
  /** When each song starts, in order. `about`: a song before it has no length. */
  starts: { at: number; about: boolean }[]
  end: number
  /** Songs without a length. */
  missing: number
}

/** Start time plus song lengths. Talk between songs is not in it. */
export function runningClock(
  songs: Pick<OrderSong, "durationSec">[],
  showStart: number
): RunningClock {
  let at = showStart
  let about = false
  const starts = songs.map(({ durationSec }) => {
    const start = { at, about }
    at += (durationSec ?? ASSUMED_SONG_SEC) * 1000
    about ||= durationSec === null
    return start
  })
  return {
    starts,
    end: at,
    missing: songs.filter((song) => song.durationSec === null).length,
  }
}
