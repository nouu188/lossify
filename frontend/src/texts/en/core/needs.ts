import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import { atStart, count, countdown, day, first, who } from "@/texts/en/words"
import type { Who } from "@/texts/values"

/** How many names stand in a sentence before "and 3 more". */
const NAMES = 3

/**
 * What needs the show admins, on Home, in the club's overview and above a show's setlist (lib/needs.ts).
 * `title`: what is open. `why`: why it matters now, or what doing it brings. `action`: the button.
 */
export const needs = {
  running: {
    title: "Rehearsal now",
    soon: ({ time }: { time: string }) => `Rehearsal at ${time}`,
    /** `answers`: "6 coming, 2 no answer" */
    why: ({
      place,
      time,
      answers,
    }: {
      place: string
      time: string
      answers: string
    }) => `${place ? `${place}, until` : "Until"} ${time}. ${answers}.`,
    action: "See who's coming",
  },
  lineup: {
    title: "The setlist is empty",
    why: "Add songs so people can start practising.",
    whyWithIdeas: (ideas: number) =>
      `${count(ideas, "idea")} so far. Add ${ideas === 1 ? "it" : "songs"} to the setlist so people can start practising.`,
    action: "Add songs",
    actionWithIdeas: "Choose from the ideas",
  },
  crew: {
    nobody: "This show has no people yet",
    onlyYou: "You're the only one in this show",
    onlyOne: "There's only one person in this show",
    why: "Add people first, then choose who plays each song.",
    action: "Add people",
  },
  people: {
    /** `open` of all `songs`. */
    title: ({ open, songs }: { open: number; songs: number }): ReactNode => {
      if (open < songs)
        return `${open} of ${songs} songs ${open === 1 ? "needs" : "need"} people`
      if (songs === 1) return "1 song needs people"
      return `${songs === 2 ? "Both" : `All ${songs}`} songs need people`
    },
    whyToday: "Some parts still need someone, or a song has no parts yet.",
    whySoon: "Choose soon, so people have time to learn their parts.",
    whyLater: "There's still time to ask who'd like to take a part.",
    action: "Choose who plays",
  },
  rehearse: {
    title: (songs: number) =>
      `${count(songs, "song")} ${songs === 1 ? "isn't" : "aren't"} in a rehearsal yet`,
    /** No rehearsal lies ahead, for whatever song. */
    noneAhead: "No rehearsal is planned yet",
    why: (songs: number) =>
      `Lossify finds the times when most of the people in ${songs === 1 ? "this song" : "these songs"} are free.`,
    action: "Plan a rehearsal",
  },
  incomplete: {
    title: (songs: number) =>
      `${count(songs, "song")} ${songs === 1 ? "is" : "are"} missing a key or a recording`,
    why: (songs: number) =>
      `People need both to practise ${songs === 1 ? "it" : "them"} on their own.`,
    action: "Add what's missing",
  },
  freeTime: {
    title: (people: number) =>
      `${count(people, "person", "people")} ${people === 1 ? "hasn't" : "haven't"} marked free time`,
    why: ({ people, days }: { people: Who; days: number }) =>
      `Without it, nobody can tell when ${who(people, NAMES)} can rehearse in the next ${days} days.`,
    onlyYou: "You haven't marked free time",
    whyOnlyYou: ({ days }: { days: number }) =>
      `Without it, nobody can tell when you can rehearse in the next ${days} days.`,
    action: "Mark my free time",
  },
  answers: {
    title: ({
      waiting,
      called,
      day: d,
    }: {
      waiting: number
      called: number
      day: Day
    }) =>
      waiting === called
        ? `${day(d)}: nobody has answered yet`
        : `${day(d)}: ${waiting} of ${called} ${waiting === 1 ? "hasn't" : "haven't"} answered`,
    onlyYou: ({ day: d }: { day: Day }) =>
      `${day(d)}: you haven't answered yet`,
    why: ({
      days,
      time,
      people,
    }: {
      days: number
      time: string
      people: Who
    }) =>
      `The rehearsal is ${countdown(days)} at ${time}. Still waiting for ${who(people, NAMES)}.`,
    whyOnlyYou: ({ days, time }: { days: number; time: string }) =>
      `The rehearsal is ${countdown(days)} at ${time}.`,
    action: "Answer",
  },
  /** `name`: shared.poll.nameInside. Somebody has to set the time. */
  settle: {
    title: ({ name }: { name: string }) => `Set the time for ${name}`,
    /** `day`: the one that suits everybody. */
    nobodyMissing: ({ day: d }: { day: Day }) =>
      `Nobody is missing on ${day(d)}.`,
    allAnswered: "Everyone has answered.",
    dayOver: ({ people }: { people: Who }) =>
      `The answer day has passed. Still waiting for ${who(people, NAMES)}.`,
    /** `days`: 0 today, 1 tomorrow. */
    firstIsNear: ({ days }: { days: number }) =>
      `The first time is ${countdown(days)}.`,
    action: "Set the time",
  },
  /** The time of a rehearsal is being chosen, and some have said nothing. */
  choosing: {
    title: ({ people, name }: { people: number; name: string }) =>
      `${count(people, "person", "people")} ${people === 1 ? "hasn't" : "haven't"} answered for ${name}`,
    why: ({ days, people }: { days: number; people: Who }) =>
      `Answer by ${countdown(days)}. Still waiting for ${who(people, NAMES)}.`,
    onlyYou: ({ name }: { name: string }) => `You haven't answered for ${name}`,
    whyOnlyYou: ({ days }: { days: number }) => `Answer by ${countdown(days)}.`,
    action: "Answer",
  },
  /** Somebody who can't come to a set rehearsal knows a better time. `day`: when it is now. */
  asked: {
    title: ({ names, day: d }: { names: string[]; day: Day }) =>
      `${first(names, NAMES)} ${names.length === 1 ? "suggests" : "suggest"} another time for ${day(d)}`,
    why: "Set that time, choose again together, or keep it.",
    action: "See the time",
  },
  gear: {
    /** `things`: the names of those nobody brings. */
    title: ({ things }: { things: string[] }) =>
      things.length === 1
        ? `Nobody's bringing ${things[0]} yet`
        : `${things.length} things with nobody to bring them`,
    why: "Choose soon, so there's time to borrow.",
    action: "Choose who brings them",
  },
  gearAnswers: {
    title: (people: number) =>
      `${count(people, "person", "people")} ${people === 1 ? "hasn't" : "haven't"} answered about their gear`,
    why: ({ people }: { people: Who }) =>
      `${atStart(who(people, NAMES))} ${people.names.length === 1 && !people.you ? "hasn't" : "haven't"} said if they can bring it.`,
    onlyYou: "You haven't answered about your gear",
    whyOnlyYou: "The others can't tell yet if you can bring it.",
    action: "Answer",
  },
  /** From the day everything has to be there until the show begins. */
  gearDay: {
    title: ({ here, things }: { here: number; things: number }): ReactNode =>
      here === 0
        ? "Nothing is here yet"
        : `${here} of ${count(things, "thing")} ${here === 1 ? "is" : "are"} here`,
    /** `open`: how many have nobody. */
    why: ({ open }: { open: number }) =>
      open > 0
        ? `${count(open, "thing")} ${open === 1 ? "has" : "have"} nobody yet.`
        : "Tick what has arrived.",
    action: "See the list",
  },
  clash: {
    title: ({ day: d }: { day: Day }) =>
      `Two rehearsals at the same time on ${day(d)}`,
    /** `other`: null when both are of the same show. `fewer`: moving the one of `show` affects fewer people. */
    why: ({
      people,
      show,
      other,
      fewer,
    }: {
      people: Who
      show: string
      other: string | null
      fewer: boolean
    }) => {
      const needed = `${atStart(who(people, NAMES))} ${people.names.length === 1 && !people.you ? "is" : "are"} needed at both`
      if (other === null) return `${needed} ${show} rehearsals.`
      const both = `${needed} rehearsals, ${show} and ${other}.`
      return fewer
        ? `${both} Moving the ${show} rehearsal affects fewer people.`
        : both
    },
    action: "Move one",
  },
  reported: {
    title: (answers: number) =>
      `${count(answers, "AI answer")} ${answers === 1 ? "was" : "were"} reported`,
    why: "Reported by members in the last 30 days. Check what went wrong.",
    action: (answers: number): string =>
      answers === 1 ? "See the report" : "See the reports",
  },
  noShow: {
    title: "There are no upcoming shows",
    why: "Create a show to add songs, people and rehearsals.",
    action: "New show",
  },
  noParts: {
    title: (people: number) =>
      `${count(people, "person", "people")} ${people === 1 ? "hasn't" : "haven't"} said what they sing or play`,
    why: ({ people }: { people: Who }) =>
      `${atStart(who(people, NAMES))} won't show up when you look for someone for a part.`,
    onlyYou: "You haven't said what you sing or play",
    whyOnlyYou: "You won't show up when others look for someone for a part.",
    action: "Choose my parts",
  },
  inNoShow: {
    title: (people: number) =>
      `${count(people, "person", "people")} ${people === 1 ? "isn't" : "aren't"} in a show`,
    why: ({ names }: { names: string[] }) =>
      `${first(names, NAMES)} joined the club but ${names.length === 1 ? "isn't" : "aren't"} in an upcoming show.`,
    action: "Add to a show",
  },
  requests: {
    title: (people: number) =>
      `${count(people, "person has", "people have")} asked to join the club`,
    why: "They're in once you accept.",
    action: "See requests",
  },
  /** About the running order. Nobody has to follow them. */
  hints: {
    voice: ({ name, songs }: { name: string; songs: number }) =>
      `${name} sings ${songs} songs in a row`,
    /** `from`, `to`: the numbers of the first and the last of these songs. */
    voiceWhy: ({
      name,
      from,
      to,
    }: {
      name: string
      from: number
      to: number
    }) =>
      `Songs ${from} to ${to}. Put another singer in between to give ${name} a break.`,
    sameKey: ({ songs }: { songs: number }) =>
      `${songs} songs in a row in the same key`,
    sameKeyWhy: ({
      key,
      from,
      to,
    }: {
      key: string
      from: number
      to: number
    }) =>
      `Songs ${from} to ${to} all start in ${key}. Put a song in another key in between for some variety.`,
  },
  invited: {
    title: (people: number) =>
      `${count(people, "person", "people")} ${people === 1 ? "hasn't" : "haven't"} joined yet`,
    why: "Lossify doesn't send emails. Ask them to sign in with the email address that was added and choose “Join”.",
    action: "See who",
  },
}
