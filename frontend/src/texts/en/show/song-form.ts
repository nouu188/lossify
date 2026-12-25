import { all } from "@/texts/en/words"

type Song = { song: string }

/** Everything about a song in one form. */
export const songForm = {
  heading: "Edit song",
  title: "Title",
  artist: "Artist",
  recording: "Recording to practise with",
  recordingLike: "YouTube, Spotify or SoundCloud link",
  /** Under the link, once it is another one. */
  losesParts:
    "With another recording, the marked parts of this song are deleted.",
  ourKey: "Our key",
  keyChange: "Changes to",
  recordingKey: "Key of the recording",
  lengthWrong: "Use minutes and seconds, for example 4:05",
  tempoWrong: ({ min, max }: { min: number; max: number }) =>
    `Enter a whole number from ${min} to ${max}`,
  noMeter: "Not set",
  sheetLike: "Any link",
  cover: "Cover",

  parts: {
    empty: "No parts yet. Add the first one below.",
    /** A part and its fields, only read out. `part`: empty until it has a name. */
    number: (n: number) => `Part ${n}`,
    name: "Part",
    nameLike: "Guitar 2",
    peopleOn: ({ part }: { part: string }) =>
      `People on ${part || "this part"}`,
    choosePeople: "Choose people",
    remove: ({ part, number }: { part: string; number: number }) =>
      `Remove ${part || `part ${number}`} from the song`,
    /** Asked when someone is on it. */
    confirm: "Confirm removing this part",
    question: ({ part, people }: { part: string; people: string[] }) =>
      `${all(people)} ${people.length === 1 ? "is" : "are"} on ${part || "this part"}. Remove this part from the song?`,
    keep: "Keep part",
  },

  saved: ({ song }: Song) => `Saved “${song}”`,
  failed: ({ song }: Song) =>
    `Couldn't save “${song}”. What you typed is still here.`,
  /** The server says it better, if it can: “Tình Cờ” is already in the setlist. */
  taken: "This song is already in the show.",
  nameAnother: "Change the title or the artist.",

  /** Closing with changes that are not saved. */
  leave: "Discard your changes",
  leaveQuestion: "Discard your changes?",
  goOn: "Keep editing",

  /** Someone deleted the song while the form was open. What was typed can be copied. */
  gone: "This song was just deleted, so your changes can't be saved. Copy what you typed if you want to keep it.",
  copyMine: "Copy what I typed",
  copied: "Copied what you typed",
  /** The lines of that copy. */
  copy: {
    key: ({ key, change }: { key: string; change: string | null }) =>
      `Key ${key}${change ? `, then ${change}` : ""}`,
    part: ({ part, people }: { part: string; people: string[] }) =>
      `${part}: ${people.join(", ") || "nobody yet"}`,
  },
}
