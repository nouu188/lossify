/** Simple key arithmetic for singers: how far apart are two keys, and what does a guitarist do about it. */

export interface MusicKey {
  /** 0 = C … 11 = B */
  pitch: number
  minor: boolean
}

const NATURAL: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}
const MAJOR_NAMES = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
]
const MINOR_NAMES = [
  "Cm",
  "C#m",
  "Dm",
  "Ebm",
  "Em",
  "Fm",
  "F#m",
  "Gm",
  "G#m",
  "Am",
  "Bbm",
  "Bm",
]
/** Open chords every beginner knows. */
const EASY_MAJOR = [0, 2, 4, 7, 9]
const EASY_MINOR = [2, 4, 9]

const mod12 = (n: number) => ((n % 12) + 12) % 12

/** Reads "C", "f#m", "B♭ minor". Null for anything that is not a plain key ("Capo 2"). */
export function parseKey(text: string | null | undefined): MusicKey | null {
  const match =
    /^\s*([A-Ga-g])\s*([#♯b♭]?)\s*(m|min|minor|maj|major)?\s*$/.exec(text ?? "")
  if (!match) return null
  const accidental = match[2] === "" ? 0 : /[#♯]/.test(match[2]) ? 1 : -1
  return {
    pitch: mod12(NATURAL[match[1].toUpperCase()] + accidental),
    minor: /^m(in(or)?)?$/.test(match[3] ?? ""),
  }
}

export const keyName = ({ pitch, minor }: MusicKey) =>
  (minor ? MINOR_NAMES : MAJOR_NAMES)[pitch]

export const transposeKey = (key: MusicKey, semitones: number): MusicKey => ({
  ...key,
  pitch: mod12(key.pitch + semitones),
})

/**
 * The shortest way from one key to another, -5 (lower) to 6 (higher) semitones. Relative keys share their
 * notes, so Em to G is 0. Null when either is not a plain key.
 */
export function semitonesBetween(
  from: string | null,
  to: string | null
): number | null {
  const a = parseKey(from)
  const b = parseKey(to)
  if (!a || !b) return null
  const major = (key: MusicKey) => key.pitch + (key.minor ? 3 : 0)
  const up = mod12(major(b) - major(a))
  return up > 6 ? up - 12 : up
}

/** Where to put a capo so the key can be played with open chords. Null when it already can, or is no plain key. */
export function capoFor(
  text: string | null
): { fret: number; shape: string } | null {
  const key = parseKey(text)
  if (!key) return null
  const shapes = key.minor ? EASY_MINOR : EASY_MAJOR
  const [fret, shape] = shapes
    .map((s) => [mod12(key.pitch - s), s])
    .sort((a, b) => a[0] - b[0])[0]
  return fret === 0
    ? null
    : { fret, shape: keyName({ pitch: shape, minor: key.minor }) }
}
