import type { ReactNode } from "react"

import { count, minutes } from "@/texts/en/words"
import { say, type Wrap } from "@/texts/say"

/** The printed setlist. */
export const setlist = {
  tab: ({ show }: { show: string }) => `${show}, setlist`,
  what: "the setlist",
  print: "Print",
  copyAsText: "Copy as text",
  copied: "Copied the setlist",
  empty: {
    title: "There's no setlist yet",
    why: "Once the show has songs in its setlist, you can view and print it here.",
  },

  options: {
    open: "Options",
    /** Read out, for the buttons and switches together. */
    label: "Setlist options",
    textSize: "Text size",
    sizes: { small: "Small", medium: "Medium", large: "Large" },
    /** Over the switches. */
    show: "Show",
    people: "Who plays what",
    keys: "Keys",
    tempo: "Tempo",
    notes: "Notes",
  },

  /** `length` in minutes. `about`: some songs have no length, so it is worked out. `end`: "20:10" */
  sum: ({
    songs,
    length,
    end,
    about,
  }: {
    songs: number
    length: number
    end: string
    about: boolean
  }) =>
    about
      ? `${count(songs, "song")}, about ${minutes(length)}, ends about ${end}`
      : `${count(songs, "song")}, ${minutes(length)}, ends ${end}`,
  /** `each`: how many minutes such a song is counted as. */
  noLength: ({ songs, each }: { songs: number; each: number }) =>
    songs === 1
      ? `1 song has no length yet. It's counted as ${each} min.`
      : `${count(songs, "song")} have no length yet. Each is counted as ${each} min.`,

  /** Over the column with the times. */
  starts: "Starts",
  /** `time`: "19:30". `spoken` hides words from the eye: they stand over the column. */
  startsAt: ({
    time,
    about,
    spoken,
  }: {
    time: string
    about: boolean
    spoken: Wrap
  }): ReactNode => say`${spoken("Starts ")}${about ? "about " : ""}${time}`,
  /** `length`: "3:52". `unit` hides words from the eye where the column says what they are. */
  lengthOf: ({
    length,
    spoken,
    unit,
  }: {
    length: string
    spoken: Wrap
    unit: Wrap
  }): ReactNode => say`${spoken("Length ")}${length}${unit(" min")}`,

  /** The browser refused to copy: the text to select by hand. */
  byHand: {
    title: "Copy the setlist",
    why: "Your browser blocked copying. Select the text and copy it yourself.",
    text: "Setlist as text",
  },
}
