import type { ReactNode } from "react"

import { all, atStart, count, first, minutes } from "@/texts/en/words"
import { unbroken } from "@/texts/say"

/** Where a song stands while it is dragged. null: nowhere. */
type Place = { number: number; section: string } | null
const at = (place: Place) =>
  place ? `number ${place.number} in ${place.section}` : "no place"

type PartOfSongs = { part: string; songs: string[] }
const oneOrMany = (songs: string[]) =>
  songs.length === 1 ? `“${songs[0]}”` : count(songs.length, "song")

/** The setlist: sections, songs, who plays them, and what is still to do. */
export const lineup = {
  /** In "Couldn't load …". */
  what: "the setlist",
  /** `minutes`: null when nothing has a length. `estimated`: some lengths are only assumed. */
  length: ({
    songs,
    minutes: long,
    estimated,
  }: {
    songs: number
    minutes: number | null
    estimated: boolean
  }) =>
    long === null
      ? count(songs, "song")
      : `${count(songs, "song")}, ${estimated ? "about " : ""}${minutes(long)}`,
  /**
   * Next to the name of a section: when it starts ("19:45") and how long it takes. A song without a length makes the
   * length of its own section a guess, and the start of those after it.
   */
  timing: ({
    time,
    minutes: long,
    startsAbout,
    takesAbout,
  }: {
    time: string
    minutes: number
    startsAbout: boolean
    takesAbout: boolean
  }) =>
    `${startsAbout ? "About " : ""}${time}, ${takesAbout ? "about " : ""}${minutes(long)}`,
  /** Spoken when only some songs are shown. */
  shown: ({ shown, songs }: { shown: number; songs: number }) =>
    `${shown} of ${songs} songs`,

  /** For members, before there is an order. */
  empty: {
    title: "There's no setlist yet",
    why: "Songs appear here once the show admins have put them in order. Until then, you can suggest one.",
    action: "See the ideas",
    /** The show is over. */
    past: "No setlist",
    pastWhy: "This show is over. No songs were added to its setlist.",
  },

  mine: (songs: number) => `My songs (${songs})`,
  layout: "Layout",
  asList: "List",
  asTable: "Table with parts",
  reorder: "Reorder",
  addSection: "Add section",

  /** Over the columns of the table, together with `music.key` and `music.length`. */
  columns: {
    song: "Song",
    ready: "Ready",
    /** Read out over the column of menus. */
    actions: "Change",
  },
  /** The heading of a column is the button for it. `songs`: titles of all songs in the setlist that have the part. */
  removePart: {
    /** Spoken. It begins with the name, which can be seen. None: the column was only opened, and just closes. */
    button: ({ part, songs }: { part: string; songs: number }) =>
      songs === 0
        ? `${part}: close this column`
        : `${part}: remove from ${count(songs, "song")}`,
    /** Only read out. */
    closed: ({ part }: { part: string }) => `Closed the column ${part}`,
    question: ({ part, songs }: PartOfSongs) =>
      `Remove ${part} from ${oneOrMany(songs)}?`,
    /** `isTaken`: someone is on it. `songs`: as in the question. `bare`: those of them without any other part. */
    why: ({
      isTaken,
      songs,
      bare,
    }: {
      isTaken: boolean
      songs: string[]
      bare: string[]
    }) =>
      [
        isTaken && "Undo brings the part back with everyone on it.",
        bare.length > 0 &&
          `${songs.length === 1 ? "The song" : atStart(oneOrMany(bare))} ${bare.length === 1 ? "has" : "have"} no other part and still ${bare.length === 1 ? "counts" : "count"} as short of people.`,
      ]
        .filter(Boolean)
        .join(" "),
    /** Below a question about one song. Several stand there as a list, each with its people. */
    people: (names: string[]) =>
      names.length > 0
        ? `On this part: ${all(names)}`
        : "Nobody is on this part yet.",
    action: ({ songs }: { songs: string[] }) =>
      songs.length === 1
        ? "Remove from the song"
        : `Remove from ${count(songs.length, "song")}`,
    done: ({ part, songs }: PartOfSongs) =>
      `Removed ${part} from ${oneOrMany(songs)}`,
    /** Someone else was faster. The list of songs stands below. */
    changed:
      "Someone has just changed this part, so nothing was removed. This is who is on it now.",
    /** Nothing is left to remove: somebody else was faster, or the songs have left the setlist. */
    gone: ({ part }: { part: string }) =>
      `No song in the setlist has ${part} any more.`,
    /** Both are followed by the reason, if there is one. */
    failed: ({ part, songs }: PartOfSongs) =>
      `Couldn't remove ${part} from ${oneOrMany(songs)}.`,
    undoFailed: ({ part }: { part: string }) => `Couldn't bring ${part} back.`,
  },
  /** On a button that leads to them. */
  moreParts: (parts: number) => count(parts, "more part"),
  /** How many of the people on a song know it: in the table under `columns.ready`, and in the list. */
  readyCell: ({
    ready,
    people,
  }: {
    ready: number
    people: number
  }): ReactNode => `${ready} of ${people}`,
  ready: ({ ready, people }: { ready: number; people: number }): ReactNode =>
    `${ready} of ${people} ready`,

  /** Under the title of a song: the reader's own parts. */
  you: ({ parts }: { parts: string[] }) =>
    `You: ${parts.map(unbroken).join(", ")}`,
  /** The reader among other names in the table. */
  me: "You",
  nobodyYet: "Nobody yet",
  /** A button. `parts`: those without anyone. Empty: the song has no parts yet. */
  needs: ({ parts }: { parts: string[] }) =>
    `Needs ${parts.join(", ") || "people"}`,
  needsSpoken: ({ parts, song }: { parts: string[]; song: string }) =>
    `Needs ${parts.join(", ") || "people"}, choose who plays in ${song}`,
  /**
   * The spoken name of a cell. It begins with what can be seen there: the names, or `music.needsSomeone`. Without
   * `hasPart` the song does not have this part and the cell shows a plus.
   */
  cell: ({
    names,
    hasPart,
    part,
    song,
  }: {
    names: string[]
    hasPart: boolean
    part: string
    song: string
  }) =>
    names.length > 0
      ? `${names.join(", ")}, ${part} in ${song}, change`
      : `${hasPart ? "Needs someone" : "Add someone"}, ${part} in ${song}`,

  /** The menu of a song. */
  menu: {
    label: ({ song }: { song: string }) => `Change ${song}`,
    earlier: "Move up",
    later: "Move down",
    toSection: "Move to section",
    endOf: ({ section }: { section: string }) => `End of ${section}`,
    /** Behind the section it is in. */
    current: "current",
    toIdeas: "Move back to Ideas",
    delete: "Delete song",
  },
  /** `number`: its new place within the section. The first one is spoken at once, the other stands next to Undo. */
  moved: ({ song, number, section }: MovedSong) =>
    `Moved “${song}” to number ${number} in “${section}”`,
  movedUndo: ({ song, number, section }: MovedSong) =>
    `Moved “${song}” to number ${number} in “${section}”`,
  movedBack: ({ song }: { song: string }) => `Moved “${song}” back`,
  movedMeanwhile: ({ song }: { song: string }) =>
    `The setlist changed while you were moving “${song}”. Here's the latest order.`,

  /** Read out to people who move a song with the keyboard. */
  drag: {
    /** Instead of the title of a song that is gone. */
    someSong: "This song",
    /** The spoken name of the handle. */
    handle: ({ song }: { song: string }) => `Move ${song}`,
    howTo:
      "Press space to pick up the song, the arrow keys to move it, space again to drop it, Escape to cancel.",
    picked: ({ song, place }: { song: string; place: Place }) =>
      `Picked up ${song}, ${at(place)}`,
    over: ({ song, place }: { song: string; place: Place }) =>
      `${song}, ${at(place)}`,
    cancelled: ({ song }: { song: string }) => `${song} is back where it was`,
  },

  toIdeas: {
    /** Asked only when the song is in a rehearsal ahead. `rehearsals`: how many. */
    question: ({ song }: { song: string }) => `Move “${song}” back to Ideas?`,
    why: (rehearsals: number) =>
      `It will also be removed from ${count(rehearsals, "upcoming rehearsal")}.`,
    action: "Move to Ideas",
    failed: ({ song }: { song: string }) => `Couldn't move “${song}”.`,
    undoFailed: ({ song }: { song: string }) =>
      `Couldn't move “${song}” back to the setlist.`,
  },
  /** The question itself is in `music.deleteSong`. `rehearsals`: ahead, with this song in them. */
  deleteWhy: (rehearsals: number) =>
    `This also deletes who plays what, the song's notes and everyone's answers${rehearsals > 0 ? `, and removes it from ${count(rehearsals, "upcoming rehearsal")}` : ""}. If you undo this straight away, the song comes back in Ideas${rehearsals > 0 ? ", but not in any rehearsal" : ""}.`,
  delete: "Delete song",
  keep: "Keep it",

  section: {
    empty: "No songs yet.",
    /** For a show admin, while there are songs to drag. */
    emptyHowTo: "No songs yet. Add a song, or drag one here.",
    /** The show is over. */
    past: "No songs.",
    name: "Section name",
    /** An example in the empty field. */
    example: "Encore",
    why: "Sections divide the setlist, for example Opening, Acoustic and Encore.",
    added: ({ section }: { section: string }) => `Added “${section}”`,
    notAdded: "Couldn't add the section.",
    notRenamed: "Couldn't rename the section.",
    /** The spoken name of its menu. */
    menu: ({ section }: { section: string }) => `Change section ${section}`,
    up: "Move section up",
    down: "Move section down",
    /** Spoken. */
    movedUp: ({ section }: { section: string }) => `Moved “${section}” up`,
    movedDown: ({ section }: { section: string }) => `Moved “${section}” down`,
    notMoved: ({ section }: { section: string }) =>
      `Couldn't move “${section}”.`,
    delete: "Delete section",
    /** Why that cannot be pressed. */
    deleteFirst: (songs: number) =>
      `Move its ${songs === 1 ? "song" : `${songs} songs`} first, then you can delete it.`,
    deleted: ({ section }: { section: string }) => `Deleted “${section}”`,
    notDeleted: ({ section }: { section: string }) =>
      `Couldn't delete “${section}”.`,
  },

  todo: {
    title: "Still to do",
    showSongs: "Show songs",
    showAll: "Show all songs",
    more: (n: number) => `${n} more`,
    fewer: "Show fewer",
    seeWho: "See who",
  },

  /** The sheet that goes through the songs without enough people. */
  cast: {
    howTo: "Choose who plays what. Changes are saved as you make them.",
    /** `of`: how many songs there are to go through. */
    step: ({ n, of }: { n: number; of: number }): ReactNode =>
      `Song ${n} of ${of}`,
    stepSpoken: ({ n, of, song }: { n: number; of: number; song: string }) =>
      `Song ${n} of ${of}, ${song}`,
    /** Someone gives a song away. */
    instead: ({ name }: { name: string }) => `Replace ${name}`,
    theirParts: ({ parts, song }: { parts: string[]; song: string }) =>
      `${parts.join(", ")} in “${song}”`,
    /** Who is on the same part and goes on with it. */
    staying: (names: string[]) =>
      `${first(names, 3)} ${names.length === 1 ? "is" : "are"} still on this part.`,
    nobody: "No replacement",
    wholeSong: "See everyone in this song",
    /** At the end: a message for everyone who is new on a part. */
    tellThem: "Let them know",
    tellThemWhy: "Lossify doesn't notify them, so send them a message.",
    nobodyNew: "There's nobody left to message.",
    /** Someone else has deleted the song meanwhile. */
    gone: ({ song }: { song?: string }) =>
      `${song ? `“${song}”` : "This song"} was deleted`,
    goneWhy: ({ hasNext }: { hasNext: boolean }): string =>
      hasNext
        ? "Someone has just deleted this song. You can continue with the next one."
        : "Someone has just deleted this song.",
  },
}

interface MovedSong {
  song: string
  number: number
  section: string
}
