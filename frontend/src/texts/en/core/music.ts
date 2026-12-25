import type { ReactNode } from "react"

import { say, type Wrap } from "@/texts/say"

/** Keys and tempo, wherever a song is shown. The signs themselves (C, Bbm, 4/4, BPM) are the same in both languages. */
export const music = {
  /** What a song has: over a column, in front of a value, above a field. */
  key: "Key",
  tempo: "Tempo",
  length: "Length",
  notes: "Notes",
  sheet: "Sheet music or chords",
  cast: "Who plays what",
  /** Instead of a name, on a part that nobody has yet. */
  needsSomeone: "Needs someone",
  openSheet: "Open the sheet music",
  /** In Google Drive: beside the page there is only the first page of it. */
  openWholeSheet: "Open the whole file in Drive",
  previousSong: "Previous song",
  nextSong: "Next song",
  deleteSong: {
    question: ({ song }: { song: string }) => `Delete “${song}”?`,
    done: ({ song }: { song: string }) => `Deleted “${song}”`,
    failed: ({ song }: { song: string }) => `Couldn't delete “${song}”.`,
  },

  noKey: "No key",
  /** Read out between two keys: "C, changes to, D". */
  changesTo: "changes to",
  /**
   * A key as it is read out: "B flat minor". `note`: "C" to "B". `rest`: what else stands behind it, such as "7" or
   * "maj". Empty for most.
   */
  spokenKey: ({
    note,
    sign,
    minor,
    rest,
  }: {
    note: string
    sign: "sharp" | "flat" | null
    minor: boolean
    rest: string
  }) => [note, sign, minor && "minor", rest].filter(Boolean).join(" "),
  /** `spoken` hides words from the eye: on the page stands a drawn note, "=" and the number. */
  tempoMark: ({ tempo, spoken }: { tempo: ReactNode; spoken: Wrap }) =>
    say`${tempo}${spoken(" beats per minute")}`,
  /** `meter`: "4/4" */
  meterMark: ({ meter, spoken }: { meter: ReactNode; spoken: Wrap }) =>
    say`${meter}${spoken(" time")}`,
  metronomeOn: ({ tempo }: { tempo: number }) => `Metronome on, ${tempo}`,
  metronomeOff: "Metronome off",
}
