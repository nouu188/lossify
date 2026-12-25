import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import { all, count, countdown, day, either, first } from "@/texts/en/words"
import { say, type Wrap } from "@/texts/say"

/** How many people a warning names before it counts the rest. */
const NAMED = 4

/** What can change about a rehearsal. Start, end and length are one choice. */
export type Choice = "songs" | "date" | "time" | "place" | "note"
const CHOICES: Record<Choice, string> = {
  songs: "the songs",
  date: "the date",
  time: "the time",
  place: "the place",
  note: "the note",
}

/** Someone on a part of the song that is planned for now. `mark` sets what they answered in its colour. */
interface Said {
  name: string
  mark: Wrap
}

/** A show's rehearsals, the one that is on, and what can be done with each. */
export const rehearsals = {
  /** In "Couldn't load …". */
  what: "the rehearsals",
  empty: {
    title: "No rehearsals yet",
    /** For show admins, who can plan one. */
    plan: "Choose the songs, and Lossify finds the times when most people are free.",
    wait: "Once a show admin plans a rehearsal, the time and place appear here.",
    /** The show has been played. */
    titleOver: "No rehearsals",
    over: "This show is over.",
  },
  toGo: (rehearsals: number) =>
    rehearsals === 0
      ? "No upcoming rehearsals"
      : count(rehearsals, "upcoming rehearsal"),
  filter: "Filter rehearsals",
  mine: "Mine",
  all: "All",
  /** Opens the planner where it says how many are free in every hour. */
  seeFreeTime: "See free time",
  /** Leads from the one that is on to those below it. */
  others: (rehearsals: number) => count(rehearsals, "more rehearsal"),
  past: (rehearsals: number) => `Past rehearsals (${rehearsals})`,

  /** The months beside the list. */
  calendar: {
    label: "Calendar",
    byDate: "Rehearsals by date",
    booked: ({ day: d, rehearsals }: { day: Day; rehearsals: number }) =>
      `${day(d)}, ${count(rehearsals, "rehearsal")}`,
    showOn: (d: Day) => `${day(d)}, the show`,
    /** What the colours mean. */
    withYou: "You're needed",
    withoutYou: "You're not needed",
    /** The reader is not in this show. */
    any: "Rehearsal",
    showDay: (d: Day) => `Show day, ${day(d)}`,
  },

  /** Above the next one that the reader has to be at. */
  next: (days: number) => `Next rehearsal, ${countdown(days)}`,
  /** `time`: "19:40–21:00" */
  neededAround: ({ time }: { time: string }) => `You're needed around ${time}`,
  neededAll: "You're needed the whole time",
  notNeeded: "You're not needed at this one",
  /** The reader's reason, where they can't change their answer any more. */
  ownNote: {
    said: ({ note }: { note: string }) => `Your note: “${note}”`,
    delete: "Delete note",
    deleted: "Deleted your note",
    failed: "Couldn't delete your note.",
  },
  wholeCast: "Everyone in the show",
  songs: "Songs in order",

  /** The one that is on. Read standing, at arm's length. */
  now: {
    where: ({
      time,
      place,
      wholeCast,
    }: {
      time: string
      place: string
      wholeCast: boolean
    }) => `${time}, ${place}${wholeCast ? ", for everyone" : ""}`,
    whoComes: "Who's coming",
    /** The songs that lose someone. */
    allSongs: "Show all songs",
    fewerSongs: "Show fewer songs",
    earlier: (songs: number) => count(songs, "earlier song"),
    /** The song that is planned for this minute. `plan` sets the rest in ordinary type. */
    song: ({ from, to, plan }: { from: string; to: string; plan: Wrap }) =>
      say`Now${plan(`, planned ${from}–${to}`)}`,
    /** `spoken` hides a word from the eye. */
    planned: ({ time, spoken }: { time: string; spoken: Wrap }) =>
      say`${spoken("Planned ")}${time}`,
    needsSomeone: "needs someone",
    said: {
      yes: ({ name }: { name: string }): ReactNode => name,
      /** `note`: when they will be there, or a few words of their own. */
      late: ({ name, mark, note }: Said & { note: string }) =>
        say`${name} ${mark(note ? `late (${note})` : "late")}`,
      no: ({ name, mark }: Said) => say`${name} ${mark("can't come")}`,
      none: ({ name, mark }: Said) => say`${name} ${mark("no answer")}`,
    },
  },

  /** Show admins write down what someone said. */
  answers: {
    /** Read out after the name on the button. */
    writeDown: "add an answer",
    openPerson: ({ name }: { name: string }) => `Open ${name}`,
    when: "What time will they be there?",
    whenFor: ({ name }: { name: string }) => `What time will ${name} be there?`,
    noTime: "No time yet",
    wrote: {
      yes: ({ name }: { name: string }) => `${name}: coming`,
      late: ({ name, time }: { name: string; time: string }) =>
        `${name}: late${time && `, ${time}`}`,
      no: ({ name }: { name: string }) => `${name}: can't come`,
    },
    notSaved: ({ name }: { name: string }) => `Couldn't save ${name}'s answer.`,
    changedSince:
      "Couldn't undo. The answer or the rehearsal has changed since.",
    notUndone: "Couldn't undo this.",
  },

  edit: "Edit rehearsal",
  editOn: (d: Day) => `Edit the ${day(d)} rehearsal`,
  moreOn: (d: Day) => `More for the ${day(d)} rehearsal`,
  /** One that is ahead is cancelled. One that is over took place, so it only goes off the list. */
  removal: {
    cancel: {
      action: "Cancel rehearsal",
      done: (d: Day) => `Cancelled the ${day(d)} rehearsal`,
      failed: "Couldn't cancel the rehearsal.",
    },
    delete: {
      action: "Delete rehearsal",
      done: (d: Day) => `Deleted the ${day(d)} rehearsal`,
      failed: "Couldn't delete the rehearsal.",
    },
  },
  cancelQuestion: (d: Day) => `Cancel the ${day(d)} rehearsal?`,
  /** `share`: this device shares messages, others copy them. */
  cancelText: ({ people, share }: { people: number; share: boolean }) =>
    `${count(people, "person", "people")} ${people === 1 ? "is" : "are"} needed at this rehearsal. Lossify doesn't notify them. You can ${share ? "share" : "copy"} a cancellation message next.`,

  /** Things to check. They inform and never block. */
  warnings: {
    /** `show`: undefined when the reader cannot open that show. */
    doubleBooked: ({
      names,
      show,
    }: {
      names: string[]
      show: string | undefined
    }) =>
      `${first(names, NAMED)} ${names.length === 1 ? "is" : "are"} also needed at ${show ? `the ${show} rehearsal` : "another rehearsal"} at this time.`,
    placeTaken: "There's another rehearsal at this place at the same time.",
    notFree: ({ names }: { names: string[] }) =>
      `${first(names, NAMED)} ${names.length === 1 ? "hasn't" : "haven't"} marked this whole time as free.`,
    past: "This time is in the past.",
    afterShow: "This rehearsal is after the show.",
    noSongs: "This rehearsal has no songs left.",
    /** `parts`: those of the song that lose their last person. */
    without: ({
      names,
      parts,
      song,
    }: {
      names: string[]
      parts: string[]
      song: string
    }) =>
      `Without ${all(names)}, there's nobody for ${either(parts)} in “${song}”.`,
    withoutMore: (songs: number) =>
      songs === 1
        ? "1 more song won't have enough people."
        : `${songs} more songs won't have enough people.`,
  },

  /** What someone else changed, for "Khoa changed … 2 min ago": "the place and the note". */
  changed: (what: Choice[]) => all(what.map((choice) => CHOICES[choice])),
}
