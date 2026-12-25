import type {
  OrderSection,
  OrderSong,
} from "@/pages/show/setlist/running-order"
import type { Ahead } from "@/texts/en/show/stage"

/** Where the reader is: the song, and its number in case that song leaves the lineup during the show. */
export interface Place {
  songId: string
  number: number
}

export const partsOf = (song: OrderSong, memberId: string | null) =>
  song.parts.filter((part) =>
    part.people.some((person) => person.id === memberId)
  )

/** The song at a place. A song that was removed gives way to the one that took its number. */
export function songAt(
  songs: OrderSong[],
  place: Place | null
): OrderSong | undefined {
  if (!place) return songs[0]
  return (
    songs.find((song) => song.id === place.songId) ??
    songs.find((song) => song.number >= place.number) ??
    songs.at(-1)
  )
}

/** The next song in one direction that passes the filter. */
export function step(
  songs: OrderSong[],
  current: OrderSong,
  direction: 1 | -1,
  filter: (song: OrderSong) => boolean = () => true
): OrderSong | undefined {
  const at = songs.indexOf(current)
  const ahead =
    direction === 1 ? songs.slice(at + 1) : songs.slice(0, at).reverse()
  return ahead.find(filter)
}

/** How far on `to` is, seen from `from`. */
export const aheadOf = (from: OrderSong, to: OrderSong): Ahead => ({
  songs: to.number - from.number,
  number: to.number,
})

/** The section's name when `next` opens a new one. */
export function newSection(
  order: OrderSection[],
  current: OrderSong,
  next: OrderSong
): string | null {
  const sectionOf = (song: OrderSong) =>
    order.find((section) => section.songs.includes(song))
  const section = sectionOf(next)
  return section && section !== sectionOf(current) ? section.name : null
}
