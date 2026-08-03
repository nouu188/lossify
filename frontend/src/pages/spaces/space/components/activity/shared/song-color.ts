/**
 * Assigns each space song a stable spectrum stop.
 *
 * The calendar badges and the rehearsal list both read from here, so one song
 * carries the same color wherever it appears in the Activity tab.
 */

export const SONG_COLOR_COUNT = 8

/** Stable index 0-7 derived from the id, so the color survives reordering. */
export function songToneFor(spaceSongId: string) {
  return (
    [...spaceSongId].reduce(
      (sum, character) => sum + character.charCodeAt(0),
      0
    ) % SONG_COLOR_COUNT
  )
}

/** The CSS color for a song, as a `var()` reference into the spectrum. */
export function songSpectrumColor(spaceSongId: string) {
  return `var(--spectrum-${songToneFor(spaceSongId) + 1})`
}
