import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import { all, count, day, first } from "@/texts/en/words"

/** How many people a sentence names before it counts the rest. */
const NAMES = 3

interface Thing {
  /** As it stands on the list: "Cajon" */
  thing: string
}

/** Who brings what to a show: the second view of the tab Setlist. A "thing" is one line of the list. */
export const gear = {
  title: "Gear",
  /** In "Couldn't load the gear list." */
  what: "the gear list",
  /** The switch between the two views of the tab Setlist. `label` is only read out. */
  views: {
    label: "Setlist: songs or gear",
    songs: "Songs",
    gear: "Gear",
  },

  /** `open`: how many have nobody. `only`: the name, when there is just one thing. */
  count: ({
    open,
    things,
    only,
  }: {
    open: number
    things: number
    only: string | null
  }): ReactNode => {
    if (open === 0) return `${count(things, "thing")}.`
    if (only) return `Nobody's bringing ${only} yet.`
    return open === things
      ? `All ${things} things still need someone.`
      : `${open} of ${things} things still need someone.`
  },
  /**
   * On the day. `only`: the name, when there is just one thing on the list. `missing`: the names of what is not here, once
   * there are few enough to read.
   */
  here: ({
    here,
    things,
    missing,
  }: {
    here: number
    things: number
    only: string | null
    missing: string[]
  }): ReactNode => {
    if (here === 0) return "Nothing is here yet."
    if (here === things)
      return `${things === 1 ? "Everything is" : `All ${things} things are`} here. After the show, check the list again so nothing gets left behind.`
    const sofar = `${here} of ${count(things, "thing")} ${here === 1 ? "is" : "are"} here.`
    return missing.length > 0
      ? `${sofar} Still missing: ${all(missing)}.`
      : sofar
  },

  /** `day`: null when it is the day of the show. `venue` may be empty. */
  time: ({
    venue,
    time,
    day: d,
  }: {
    venue: string
    time: string
    day: Day | null
  }) =>
    `Bring everything ${venue ? `to ${venue} ` : ""}by ${time}${d ? ` on ${day(d)}` : ""}.`,
  noTime: "No arrival time yet.",
  addTime: "Add a time",
  add: "Add gear",
  chooseByPlayers: "Choose by who plays",
  silent: ({ names }: { names: string[] }) =>
    `${count(names.length, "person", "people")} ${names.length === 1 ? "hasn't" : "haven't"} answered: ${first(names, NAMES)}`,
  dayChanged: "The date has changed, so everyone answers again.",
  tellThemWhy: "Lossify doesn't notify them, so send them a message.",

  /** Two headings over the list. The first also stands over what the reader has not answered yet. */
  yours: "For you to bring",
  others: "Everything else",
  /** Under an instrument. `together`: the song with the most people playing it at once. */
  used: ({
    songs,
    together,
  }: {
    songs: number
    together: { song: string; players: number } | null
  }) =>
    `Used in ${count(songs, "song")}.${together ? ` “${together.song}” needs ${together.players} players.` : ""}`,
  nobody: "Nobody yet.",
  /** The same once the show is over. */
  nobodyDid: "Nobody was down for it.",
  oneMore: "One more person is needed.",
  notNeeded: ({ thing }: Thing) =>
    `No song in the setlist needs ${thing} any more.`,
  wasAt: ({ place }: { place: string }) =>
    `It was already at ${place}. The venue has changed.`,
  atVenue: "Already at the venue",
  /** Ticked on the day: beside a thing, and as the name of its box. */
  isHere: "Here",
  tick: ({ thing }: Thing) => `${thing}, here`,

  /** Names the group of buttons with people. */
  choose: ({ thing }: Thing) => `Choose who brings ${thing}`,
  /** One of these people. `carries`: how many things they are down for already. */
  person: ({ name, carries }: { name: string; carries: number }) =>
    carries > 0 ? `${name}, bringing ${count(carries, "thing")}` : name,
  someone: "Choose someone",
  someoneElse: "Someone else",
  another: "Add someone",
  changePeople: "Change who brings it",
  changePeopleOf: ({ thing }: Thing) => `Change who brings ${thing}`,
  whoBrings: ({ thing }: Thing) => `Who brings ${thing}?`,
  nobodyFound:
    "Nobody in this show has that name. Someone from outside is bringing it? Choose “Already at the venue” and note who.",
  /** In grey behind a name. */
  carries: (things: number) => `bringing ${count(things, "thing")}`,
  says: {
    yes: "can bring it",
    no: "can't bring it",
    none: "no answer yet",
  },
  /** To write down for somebody. */
  answers: { yes: "Can bring it", no: "Can't bring it" },
  /** Read out behind a name: what its button is for. */
  writeDown: "add their answer",

  addNote: "Add a note",
  editNote: "Edit the note",
  remove: "Remove from the list",
  note: {
    title: ({ thing }: Thing) => `Note for ${thing}`,
    label: "Note",
    example: "For example: 4 of them, or with the stand and pedal",
    whoSees: "Everyone in the show sees it.",
  },

  /** The sheet "Add gear". */
  adding: {
    name: "Name",
    example: "For example: Bass amp",
    /** Names the group of what was typed here. */
    typed: "What you typed",
    often: "Often needed",
    oftenWhy: "Each tap adds one.",
    /** Offered to every show. Each language names what its clubs call these things. */
    usual: [
      "Guitar amp",
      "Instrument cables",
      "Microphones",
      "Mic stands",
      "Extension lead",
      "Music stands",
    ],
    /** Read out once a typed name is on the list. */
    onList: ({ thing }: Thing) => `Added ${thing}`,
  },

  /** The sheet for the time everything has to be there. */
  when: {
    title: "When should it be there?",
    rehearsal: ({ day: d, time }: { day: Day; time: string }) =>
      `Rehearsal on ${day(d)}, ${time}`,
    otherDay: "Another day",
    day: "Day",
    time: "By what time?",
    none: "Remove the time",
    missingDay: "Choose a day",
  },

  /** Messages, each with Undo. */
  done: {
    chosen: ({ name, thing }: Thing & { name: string }) =>
      `${name} is down to bring ${thing}`,
    chosenAll: (things: number) => `Chose people for ${count(things, "thing")}`,
    changed: ({ thing }: Thing) => `Changed who brings ${thing}`,
    atVenue: ({ thing }: Thing) => `${thing}: already at the venue`,
    notAtVenue: ({ thing }: Thing) => `${thing}: not at the venue`,
    removed: ({ thing }: Thing) => `Removed ${thing} from the list`,
    note: ({ thing }: Thing) => `Saved the note for ${thing}`,
    answer: ({ name }: { name: string }) => `Saved ${name}'s answer`,
    time: {
      added: "Added the time",
      changed: "Changed the time",
      removed: "Removed the time",
    },
  },
  failed: {
    people: ({ thing }: Thing) => `Couldn't save who brings ${thing}.`,
    peopleOfAll: "Couldn't save who brings what.",
    add: ({ thing }: Thing) => `Couldn't add ${thing}.`,
    other: "Couldn't save. Try again.",
    undo: "Couldn't undo this.",
  },

  empty: {
    title: "Nothing to bring yet",
    forAdmin:
      "Instruments show up here once the setlist has them. Amps, cables and stands you can add now.",
    forMember:
      "Once the setlist has instruments, you'll see here who brings what.",
    over: "Nothing was on the list",
    overWhy: "This show was played without a list on Lossify.",
  },

  /** Before somebody is taken out of the show. */
  leaving: ({ name, things }: { name: string; things: string[] }) =>
    `${name} is down to bring ${all(things)}. Someone else will be needed for that.`,
  /** Before the reader leaves it. */
  leavingYou: ({ things }: { things: string[] }) =>
    `Someone else will have to bring ${all(things)}.`,
  /** After somebody was brought back: others bring these things now, or nobody has to any more. */
  notBack: ({ name, things }: { name: string; things: number }) =>
    `${name} is no longer down to bring ${count(things, "thing")}.`,
}
