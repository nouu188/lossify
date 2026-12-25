import type { ReactNode } from "react"

import { all, atStart, count, first } from "@/texts/en/words"
import { say, type Wrap } from "@/texts/say"

/** What someone tries on the metronome, or only the half of it that is different. */
export interface TriedPace {
  tempo?: number | null
  /** "6/8" */
  meter?: string | null
}
type Place = { part: string; song: string }

/** "96 BPM", "6/8", "96 BPM in 6/8" */
const pace = ({ tempo, meter }: TriedPace) =>
  [tempo && `${tempo}\u00a0BPM`, meter].filter(Boolean).join(" in ")
const songs = (n: number) => (n === 0 ? "no songs yet" : count(n, "song"))
const NAMES = 3

/** One song: how it goes, who plays it, and choosing them. */
export const song = {
  /** After "Couldn't load". */
  what: "this song",
  /** Names the row of buttons above the song. */
  buttons: "Song",
  gone: "This song isn't in the show any more",
  goneWhy: "It may have been deleted.",
  backToLineup: "Back to setlist",
  /** On the cover, under title and artist. */
  place: ({
    number,
    songs,
    section,
  }: {
    number: number
    songs: number
    section: string
  }): ReactNode => `Song ${number} of ${songs}, ${section}`,
  idea: "An idea, not in the setlist yet",

  /** What the reader sings and plays, as a heading. */
  you: ({ parts }: { parts: string[] }) => `You: ${parts.join(", ")}`,
  howReady: "How ready are you? Everyone in the show can see your answer.",
  shouldWe: "Should we perform this song?",
  like: "Like",
  liked: "Liked",
  likes: (people: number) =>
    people === 0
      ? "No likes yet."
      : `${people} ${people === 1 ? "person likes" : "people like"} it.`,

  key: {
    /** Plays its note, then its chord. */
    hear: "Hear the key",
    sameAsRecording: "The recording is in the same key.",
    /** `semitones`: below 0 when the show plays it lower. */
    recordingIn: ({
      key,
      semitones,
      strong,
    }: {
      key: ReactNode
      semitones: number
      strong: Wrap
    }) =>
      say`The recording is in ${key}. We play it ${strong(`${count(Math.abs(semitones), "semitone")} ${semitones > 0 ? "higher" : "lower"}`)}.`,
    capo: ({ fret, shape }: { fret: number; shape: ReactNode }) =>
      say`Guitar: capo on fret ${fret}, play ${shape} chords.`,
    /** `keys`: "An Dm, Hà C" */
    others: ({ keys }: { keys: ReactNode }) =>
      say`Keys that suit others: ${keys}`,
    yours: "Your key",
    /** Over the same buttons, while the reader has not saved a key. */
    findYours: "Does this key suit you?",
    lower: "Lower",
    higher: "Higher",
    suitsMe: "This is my key",
    saved: (_tone: { key: string }) =>
      "Saved. Everyone in the show can see which key suits you.",
    removed: "Removed your key",
    failed: "Couldn't save your key.",
    karaoke: "Find a karaoke version in this key",
  },

  tempo: {
    /** Under or behind the number of a tempo. */
    unit: (): ReactNode => "beats per minute",
    withUnit: (tempo: number): ReactNode => `${tempo} beats per minute`,
    /** The tempo is not known yet. The recording can be tapped along with, only played, or there is none. */
    unknownTapHere:
      "No tempo yet. Play the recording and tap along to find it.",
    unknownWithRecording:
      "No tempo yet. Play the recording and tap along to find it.",
    unknown: "No tempo yet. Sing the song and tap along to find it.",
    playAndTap: "Play and tap along",
    tap: "Tap the beat",
    keepTapping: "Keep tapping",
    showPlays: (old: TriedPace) => `The show uses ${pace(old)}.`,
    backTo: (old: TriedPace) => `Back to ${pace(old)}`,
    use: (tried: TriedPace) => `Use ${pace(tried)} for the show`,
    adminCanSave: (tried: TriedPace) =>
      `A show admin can save ${pace(tried)} for everyone.`,
    saved: ({ song, ...tried }: TriedPace & { song: string }) =>
      `Saved ${pace(tried)} for “${song}”`,
    failed: "Couldn't save the tempo.",
    /** Someone else saved another one first. `name`: null when nobody knows who. `ago`: null for a moment ago. */
    changedByOther: ({
      name,
      ago,
      ...theirs
    }: TriedPace & { name: string | null; ago: string | null }) => {
      const what = pace(theirs)
      const change = what ? `changed the tempo to ${what}` : "removed the tempo"
      return `${name ?? "Someone"} ${ago ? `${change} ${ago}` : `has just ${change}`}. Choose again to use yours.`
    },
  },

  metronome: {
    /** One button on a phone: it unfolds the metronome, then starts and stops it. */
    open: "Open the metronome",
    startIt: "Start the metronome",
    stopIt: "Stop the metronome",
    start: "Start",
    stop: "Stop",
    slower: "Slower",
    faster: "Faster",
    sound: "Sound",
    meter: "Time signature",
    soundRefused:
      "Your browser is blocking the sound, so you can only see the beat. Choose “Stop”, then “Start” to try again.",
    /** 6/8, 9/8 and 12/8: three clicks to one beat. */
    threeClicks: ({ meter, beats }: { meter: string; beats: number }) =>
      `${meter} has ${beats} beats, with 3 clicks each. Tap once per beat.`,
  },

  cast: {
    /** The song has no parts. The second one: after the show. */
    empty: "Nobody has been chosen for this song yet.",
    emptyOver: "Nobody was chosen for this song.",
    /** A part that stayed empty, after the show. */
    nobodyWas: "Nobody",
    /** A part and its song, in a list with several songs. */
    partOf: ({ part, song }: { part: string; song: ReactNode }) =>
      say`${part} in ${song}`,
    /** Buttons and groups that say no more than "Change" on the page. `song`: only where there are several. */
    change: ({ part, song }: { part: string; song: string | null }) =>
      `Change people for ${part}${song ? ` in ${song}` : ""}`,
    choose: ({
      part,
      song,
      instead,
    }: Place & { /** Who gives the part away. */ instead: string | null }) =>
      `${part} in ${song}: choose someone${instead ? ` instead of ${instead}` : ""}`,
    addPart: "Add part",

    /** Nobody to suggest. `another`: someone gives the part away, so it is about all the others. */
    allInSong: ({ part, another }: { part: string; another: boolean }) =>
      `Everyone${another ? " else" : ""} who can do ${part} is already in this song.`,
    nobodyPlays: ({ part, another }: { part: string; another: boolean }) =>
      `Nobody${another ? " else" : ""} in this show can do ${part} yet.`,
    /** How busy someone is, behind their name. */
    songs,
    person: ({ name, songs: n }: { name: string; songs: number }) =>
      `${name}, ${songs(n)}`,
    someoneElse: "Someone else",
    someone: "Choose someone",

    /** The list with everyone. */
    whoIsOn: ({ part }: { part: string }) =>
      part ? `Who's on ${part}?` : "Who's on this part?",
    search: "Search people",
    groups: {
      onPart: "On this part",
      canPlay: "Can do this part",
      inSong: "Already in this song",
      others: "Everyone else",
    },
    /** Under a name: other parts in this song, and all songs. */
    detail: ({ alsoOn, songs: n }: { alsoOn: string[]; songs: number }) =>
      alsoOn.length > 0
        ? `Also on ${all(alsoOn)}, ${songs(n)}`
        : atStart(songs(n)),
    noSuchName: "Nobody in this show has that name.",
    onlyFromShow: "Only people in this show can have a part.",
    addToShow: "Add people to the show",
    several: "Choose several",
    fromClub: "In the club, not in this show",
    fromClubWhy: ({ part }: { part: string }) =>
      `Can do ${part}. Choose someone to add them to the show.`,
    nobodyInClub: ({ part, another }: { part: string; another: boolean }) =>
      `Nobody${another ? " else" : ""} in the club can do ${part}.`,

    /** What a change did, by the names of whoever is new on the part and whoever is not on it any more. */
    changed: ({
      part,
      song,
      added,
      removed,
    }: Place & { added: string[]; removed: string[] }) => {
      const place = `${part} in “${song}”`
      if (added.length > 0 && removed.length > 0)
        return `${first(added, NAMES)} ${added.length === 1 ? "takes" : "take"} over ${place} from ${first(removed, NAMES)}`
      if (added.length > 0) return `Added ${first(added, NAMES)} to ${place}`
      if (removed.length > 0)
        return `Removed ${first(removed, NAMES)} from ${place}`
      return `Added ${part} to “${song}”`
    },
    /**
     * The part itself goes, with everyone on it: under the list of people, and in the form of the song. The same verb in
     * the message after it, and in `lineup.removePart`.
     */
    removePart: "Remove this part from the song",
    partRemoved: ({ part, song }: Place) => `Removed ${part} from “${song}”`,
    /** Under that, when it was the last one. */
    noPartsLeft: "The song has no parts left.",
    /** Someone else was faster, so it was not removed. */
    partStayed: ({ part, song }: Place) =>
      `Someone was just added to ${part} in “${song}”, so the part stays.`,
    /** Followed by the reason, if there is one. */
    partNotRemoved: ({ part, song }: Place) =>
      `Couldn't remove ${part} from “${song}”.`,
    failed: ({ parts, song }: { parts: string[]; song: string }) =>
      `Couldn't save ${all(parts)} in “${song}”.`,
    newInShow: ({ name, part, song }: Place & { name: string }) =>
      `Added ${name} to the show, on ${part} in “${song}”`,
    /** Undo did not work. */
    stillInShow: ({ name }: { name: string }) =>
      `Couldn't undo. ${name} is still in the show.`,
    notInShow: ({ name }: { name: string }) =>
      `Couldn't add ${name} to the show.`,
  },
}
