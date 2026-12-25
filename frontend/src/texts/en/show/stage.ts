import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import { all, day as dayText } from "@/texts/en/words"
import { say, type Wrap } from "@/texts/say"

/** The reader's next song: how many songs further on (1 is the next one), and its number in the show. */
export interface Ahead {
  songs: number
  number: number
}

/** Stage view: read at arm's length, in the dark. */
export const stage = {
  tab: (show: string) => `${show}, stage view`,
  /** Read out when the page is turned. */
  turnedTo: ({
    number: n,
    songs,
    title,
  }: {
    number: number
    songs: number
    title: string
  }) => `Song ${n} of ${songs}, ${title}`,
  /** Over the title. `big`: the number of the song in poster type. */
  place: ({
    number: n,
    songs,
    big,
  }: {
    number: number
    songs: number
    big: Wrap
  }): ReactNode => say`${big(String(n))} of ${songs}`,
  /** Read out in front of the key: "C", "C, changes to, D". */
  key: ({ key, spoken }: { key: ReactNode; spoken: Wrap }): ReactNode =>
    say`${spoken("Key: ")}${key}`,
  /** Under a part that the reader has. `others`: who else has it. */
  you: ({ others }: { others: string[] }) => all(["You", ...others]),
  /** Read out behind the tempo, which is a button. */
  showBeat: ", show the beat",

  lastOfShow: "Last song of the show",
  yourLast: "Your last song",
  noMore: "You have no more songs",
  yourNext: ({ songs, number: n }: Ahead) =>
    songs === 1 ? "Your next song" : `Your next song: number ${n}`,
  youAreOn: ({ songs, number: n }: Ahead) =>
    songs === 1 ? "You're on next" : `You're on at song ${n}`,
  nextSection: (name: string) => `Next section: ${name}`,
  next: "Next",
  /** `day` is null when it was saved today. */
  savedCopy: ({ day, time }: { day: Day | null; time: string }) =>
    `Saved copy from ${day ? `${dayText(day)}, ` : ""}${time}`,

  exit: "Exit",
  /** `time` since the show began: "12:05", "1:02:05" */
  elapsed: ({ time, spoken }: { time: string; spoken: Wrap }): ReactNode =>
    say`${spoken("Time since the start: ")}${time}`,
  startClock: "Start the clock",
  stopClock: "Stop the clock",
  clockStarted: ({ time }: { time: string }) => `Clock started at ${time}`,

  /** The button that opens the list of songs, and its heading. */
  songs: "Setlist",
  yourParts: ({ parts }: { parts: string[] }) => `You: ${parts.join(", ")}`,
  onlyMine: ({ songs, quiet }: { songs: number; quiet: Wrap }): ReactNode =>
    say`Only my songs ${quiet(`(${songs})`)}`,
  screen: "Screen",
  dim: "Dim",
  colour: "Colour",
  fullScreen: "Full screen",

  backToShow: "Back to the show",
  empty: {
    title: "There's no setlist yet",
    why: "Once the setlist has songs, each one gets its own page here.",
  },
  /** No connection, and nothing saved on this device. */
  notSavedHere:
    "There's no saved copy of this show on this device. Check your connection and try again.",
}
