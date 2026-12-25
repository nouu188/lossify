/** What the practice controls need from whatever is playing (a YouTube player, or a file of the singer's own). */
export interface Media {
  play(): void
  pause(): void
  seek(seconds: number): void
  setRate(rate: number): void
  time(): number
  duration(): number
  /** Speeds this source can play, slowest first. */
  rates: number[]
}
