import type { ReactNode } from "react"

import { say, type Wrap } from "@/texts/say"
import { count, countdown } from "@/texts/en/words"

/** "Both", "All 5" */
const every = (n: number) => (n === 2 ? "Both" : `All ${n}`)

/** The most urgent things over all shows, and the first steps of a new club. What is open is said in core/needs.ts. */
export const overview = {
  what: "the overview",
  /** For someone whose shows are all over. The title is shows.noneAhead. */
  nothingAhead:
    "Once you're a show admin of an upcoming show, anything left to do appears here.",

  /** Above the news on the poster: the show it is about. `days` from now. */
  show: ({ show, days }: { show: string; days: number }) =>
    `${show}, ${countdown(days)}`,
  today: {
    above: ({ time }: { time: string }) => `Today, ${time}`,
    /** Where the show has no venue. */
    text: "On stage today.",
  },
  calm: {
    title: "Nothing left to do",
    text: "Every song has enough people, a key, a recording and a rehearsal.",
    /** Something can wait. */
    titleWaiting: "Nothing is urgent",
    textWaiting: "What's left can wait.",
  },

  /** The list beside the poster. */
  open: {
    due: "Next",
    waiting: "Not urgent",
    /** In front of why something is needed, as a sentence of its own. */
    show: ({ show, days }: { show: string; days: number }) =>
      `${show}, ${countdown(days)}.`,
    more: (n: number) => `Show ${n} more`,
    moreByShow: (n: number) => `See ${n} more, sorted by show`,
    moreWaiting: (n: number) => `See ${n} more, not urgent`,
    /** Stands where a show has its name: what is open in the club itself. */
    club: "The club",
  },

  /** The rows with every show that is ahead. */
  shows: {
    title: "Coming up",
    /** For someone who runs only some of the club's shows. */
    yours: (n: number): string => (n === 1 ? "Your show" : "Your shows"),
    all: (n: number) => `See all ${n} shows`,
    /** `big`, `small`: the number and the word under it. */
    daysLeft: ({
      days,
      big,
      small,
    }: {
      days: number
      big: Wrap
      small: Wrap
    }) => say`${big(String(days))} ${small(days === 1 ? "day" : "days")}`,
    today: "Today",

    songs: "Songs",
    /** How many of them have everyone they need. */
    songsFact: ({
      songs,
      needPeople,
    }: {
      songs: number
      needPeople: number
    }): ReactNode => {
      if (songs === 0) return "No songs yet"
      const complete = songs - needPeople
      if (songs === 1)
        return complete === 1 ? "1 song, enough people" : "1 song, needs people"
      if (complete === songs) return `${every(songs)} have enough people`
      if (complete === 0) return `${every(songs)} need people`
      return `${complete} of ${songs} ${complete === 1 ? "has" : "have"} enough people`
    },
    practice: "Practice",
    /** A song is ready when it has everyone and all of them say so. */
    practiceFact: ({
      songs,
      ready,
    }: {
      songs: number
      ready: number
    }): ReactNode => {
      if (songs === 0) return "No songs yet"
      if (ready === 0) return "No songs ready yet"
      if (ready < songs) return `${ready} of ${count(songs, "song")} ready`
      return songs === 1 ? "1 song, ready" : `${every(songs)} songs are ready`
    },
    /** Who has not said how well they know their songs. */
    silent: (people: number) =>
      `${count(people, "person", "people")} ${people === 1 ? "hasn't" : "haven't"} answered`,
    rehearsal: "Rehearsal",
    noRehearsal: "None planned",
  },

  /** pages/club/overview/first-steps.ts. `done`: what there is now. `open`: what it takes. */
  steps: {
    title: "First steps",
    /** Above the step on the poster. */
    above: ({ step, all }: { step: number; all: number }): ReactNode =>
      `Step ${step} of ${all}`,
    here: "You are here.",
    /** The tick, read out. */
    ticked: "Done",
    invite: {
      title: "Invite people",
      open: "Share the invite link in your group chat. Anyone who opens it and signs in can join.",
      joined: (people: number) => `${count(people, "member")} so far.`,
      invited: (people: number) =>
        `${count(people, "person", "people")} invited by email. Ask them to sign in and choose “Join”.`,
    },
    show: {
      title: "Create a show",
      open: "A name and a date are enough to start with.",
      done: ({ name }: { name: string }) => `Created ${name}.`,
    },
    songs: {
      title: "Add songs to the setlist",
      open: "Then everyone can see their songs and the key of each one.",
      /** There is no show yet. */
      later: "Create a show first, then you can add songs.",
    },
  },
}
