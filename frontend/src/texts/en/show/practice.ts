import type { ReactNode } from "react"

import { say, type Wrap } from "@/texts/say"

/** The recording on the song page, and practising with it. */
export const practice = {
  title: "Practise",
  play: "Play",
  pause: "Pause",
  loading: "Loading the recording…",
  /** On the button, while it cannot be used. */
  loadingButton: "Loading the recording",
  /** `provider`: "Spotify" */
  playFrom: ({ song, provider }: { song: string; provider: string }) =>
    `Play ${song} from ${provider}`,
  onlyYouTube:
    "Repeating, changing the speed and marking parts only work with YouTube recordings.",
  back: (seconds: number) => `Back ${seconds} seconds`,
  forward: (seconds: number) => `Forward ${seconds} seconds`,
  pausedByScroll: "Paused. YouTube only plays while the video is on screen.",

  /** YouTube's player has this name. */
  player: ({ song }: { song: string }) => `YouTube player: ${song}`,
  /** Why it does not play. */
  problems: {
    removed: "This video was deleted or made private. It needs another link.",
    onlyThere: "The owner of this video only allows it to play on YouTube.",
    failed: "YouTube can't play this video here.",
    unreachable:
      "Couldn't reach YouTube. Check your connection, or turn off your ad blocker and try again.",
  },
  opensElsewhere: "This link opens in a new tab.",
  noRecording: "No recording yet.",
  openRecording: "Open the recording",
  lookOnYouTube: "Find on YouTube",
  tryAgain: "Try again",
  changeLink: "Change the link",
  addLink: "Add a link",

  position: "Position in the song",
  /** Both like "1:05". */
  positionOf: ({ time, length }: { time: string; length: string }) =>
    `${time} of ${length}`,
  speed: "Speed",
  speedIs: (percent: number) => `Speed, ${percent} percent`,

  /** The button that starts to repeat a stretch, and the one that ends the stretch. */
  repeat: "Repeat",
  toHere: "To here",
  stopRepeating: "Stop repeating",
  /** `strong` sets it in bold. */
  repeatingFrom: ({ time, strong }: { time: string; strong: Wrap }) =>
    say`Repeating from ${strong(time)}. Choose “To here” where it should stop.`,
  /** `part`: null for a stretch without a name. */
  repeating: ({ part }: { part: string | null }) =>
    `Repeating${part ? ` ${part}` : ""}`,
  start: { label: "Start", earlier: "Start earlier", later: "Start later" },
  end: { label: "End", earlier: "End earlier", later: "End later" },

  parts: "Parts of the song",
  markWhy:
    "Mark the verse and chorus once, then everyone can jump to them, repeat them and see who sings what.",
  mark: "Mark parts and people",
  marked: "Done",
  /** `strong` sets the question in bold. */
  markHere: ({ strong }: { strong: Wrap }): ReactNode =>
    say`${strong("Which part starts here?")} Everyone in the show can see the parts you mark.`,
  /** Saved with the song in the language of whoever marks it. */
  partNames: [
    "Intro",
    "Verse",
    "Pre-chorus",
    "Chorus",
    "Bridge",
    "Solo",
    "Outro",
  ],
  otherName: "Another name",
  addPart: "Mark",
  /** Instead of the names to choose from, while nothing plays. */
  playToMark: "Play the song to mark more parts.",
  /** The button beside a marked part that opens the list of people. */
  peopleOf: ({
    part,
    time,
    isEmpty,
  }: {
    part: string
    time: string
    isEmpty: boolean
  }) => `${isEmpty ? "Add people to" : "Change who is on"} ${part} at ${time}`,
  removePart: ({ part, time }: { part: string; time: string }) =>
    `Remove ${part} at ${time}`,
  removedPart: ({ part }: { part: string }) => `Removed “${part}”`,
  partsNotSaved: "Couldn't save the parts.",
}
