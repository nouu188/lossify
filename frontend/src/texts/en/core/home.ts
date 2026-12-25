import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import { shows } from "@/texts/en/core/shows"
import { all, count, countdown, day, weekday } from "@/texts/en/words"
import { say } from "@/texts/say"

/** Someone who is in the show, perhaps without a song. */
const mine = (songs: number) =>
  songs > 0 ? shows.mine.songs(songs) : shows.mine.noSongs

/** Home. What the shows of the reader need is in needs.ts. */
export const home = {
  /** In "Couldn't load your shows." */
  yourShows: "your shows",

  /** The poster about the next rehearsal. */
  rehearsal: {
    now: "Rehearsal now",
    startsIn: (minutes: number) => `Rehearsal starts in ${minutes} min`,
    /** In the next hours. `ahead`: "in 3 h", from format.ago(). */
    soon: ({ ahead }: { ahead: string }) => `Next rehearsal, ${ahead}`,
    next: ({ days }: { days: number }) => `Next rehearsal, ${countdown(days)}`,
    /** The largest line of the page: "Sat 19:00". */
    title: ({ day: d, time }: { day: Day; time: string }) =>
      `${weekday(d)} ${time}`,
    /** Under it. `time`: when it ends. */
    until: ({ day: d, time }: { day: Day; time: string }) =>
      `${day(d)}, until ${time}`,
    wholeCast: ({ show }: { show: ReactNode }) => say`${show}, for everyone`,
    /** Not all of the rehearsal is for the reader. `time`: "19:40–21:00" */
    yourSongs: ({ songs, time }: { songs: number; time: ReactNode }) =>
      say`You have ${count(songs, "song")}, around ${time}`,
  },

  /** The poster about the next show, while no rehearsal needs the reader before it. `songs`: how many are theirs. */
  show: {
    today: "The show is today",
    next: ({ days }: { days: number }) => `Next show, ${countdown(days)}`,
    noRehearsalForYou: ({ songs }: { songs: number }) =>
      `${mine(songs)}. You have no upcoming rehearsals.`,
    /** These two are for whoever runs the show. */
    noRehearsal: ({ songs }: { songs: number }) =>
      `${mine(songs)}. No rehearsal is planned yet.`,
    rehearsalForOthers: ({
      songs,
      day: d,
      time,
    }: {
      songs: number
      day: Day
      time: string
    }) =>
      `${mine(songs)}. Next rehearsal: ${day(d)}, ${time}. You're not needed at this one.`,
  },

  /** The poster about the last show, while none is ahead. */
  last: {
    title: ({ days }: { days: number }) => `Last show, ${countdown(days)}`,
    /** `mine`: how many of the songs the reader was on. */
    songs: ({ songs, mine }: { songs: number; mine: number }): ReactNode =>
      `${count(songs, "song")}${mine > 0 ? `, and you performed ${mine}` : ""}`,
    yourSongs: "Songs you performed",
    pictures: "See the pictures",
    /** The same button while people sort them. */
    sort: "Sort pictures",
  },
  whatsNext: {
    title: "What's next",
    forAdmin:
      "There are no upcoming shows. Create one to add songs, people and rehearsals.",
    forMember:
      "You have no upcoming shows. Your songs and rehearsals appear here once a show admin adds you to one.",
  },
  /** Nobody has been in a show here yet, or the reader has not. */
  noShows: {
    title: "No shows yet",
    why: "Create the first show to add songs, people and rehearsals.",
    notInOne: "You're not in a show yet",
    notInOneWhy:
      "Your songs and rehearsals appear here once a show admin adds you. They can see what you sing or play and when you're free.",
  },

  songs: {
    title: "Your songs",
    /** Those of the rehearsal on the poster. */
    forRehearsal: "Practise for this rehearsal",
    others: "Your other songs",
    /** `inCharge`: the reader can choose who plays what. */
    none: ({ inCharge }: { inCharge: boolean }) =>
      `You don't have a song yet. ${inCharge ? "Choose who plays what in the show's setlist." : "Once a show admin gives you a part, you can practise it from here."}`,
  },

  /** Rehearsals whose time is being chosen. The heading is `shared.poll.title`. */
  choosing: {
    /** `name`: shared.poll.name */
    of: ({ show, name }: { show: string; name: string }) => `${show}: ${name}`,
    answered: "You've answered. You can change it until the time is set.",
    answer: "Answer",
  },

  /** What the reader brings to their shows. */
  gear: {
    title: "Gear to bring",
    /** Over the things of one show. `by`: when they have to be there, and the day if it is not the day of the show. */
    show: ({
      show,
      day: d,
      time,
      venue,
      by,
    }: {
      show: ReactNode
      day: Day
      /** When it begins. */
      time: string
      venue: string
      by: { time: string; day: Day | null } | null
    }): ReactNode =>
      by
        ? say`${show}, ${day(d)}, ${venue ? `at ${venue} ` : "there "}by ${by.time}${by.day ? ` on ${day(by.day)}` : ""}`
        : say`${show}, ${day(d)}, starts at ${time}`,
    /** From the day before on. `days` until it has to be there; null: that time is over. `time`: null without one. */
    bring: ({
      things,
      venue,
      time,
      days,
    }: {
      things: string[]
      venue: string
      time: string | null
      days: number | null
    }) =>
      `Bring ${all(things)}${venue ? ` to ${venue}` : ""}${days !== null && time ? ` by ${time}` : ""}${days === null ? "" : ` ${countdown(days)}`}.`,
    list: "See the list",
    /** One quiet line for a show that is further away. */
    later: ({
      show,
      day: d,
      things,
    }: {
      show: string
      day: Day
      things: string[]
    }) => `${show}, ${day(d)}: ${things.join(", ")}`,
  },

  /** Above what the shows of the reader need. */
  needsTitle: (_shows: number) => "Still to do",
  moreInClub: (more: number) => `And ${more} more in Club`,

  later: {
    title: "Later rehearsals",
    none: "You have no other rehearsals.",
    sameTime: ({ show }: { show: string }) =>
      `Same time as the ${show} rehearsal.`,
    noFreeTime:
      "You haven't marked any free time for the next two weeks, so nobody can tell when you can rehearse.",
  },
  shows: "Your shows",
}
