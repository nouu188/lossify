import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import {
  all,
  count,
  countdown,
  day,
  first,
  minutes,
  span,
} from "@/texts/en/words"
import { say, unbroken, type Wrap } from "@/texts/say"

/** How many people stand under a suggested time before the rest is counted. */
const NAMED = 3

const called = (people: number) =>
  people === 0 ? "Nobody needed yet" : `${people} needed`

/** `n`: 0 is this one. `first`, `last`: its Monday and its Sunday. */
interface WeekOf {
  n: number
  first: Day
  last: Day
}
const ofWeek = ({ n, first: monday, last }: WeekOf) =>
  ["this week", "next week"][n] ?? span(monday, last)

interface Place {
  song: string
  /** 1 for the first of `all` songs. */
  place: number
  all: number
}

/** Planning a rehearsal, and changing one. */
export const planner = {
  /** In "Couldn't load …". */
  what: "the planner",
  backToRehearsals: "Back to rehearsals",
  adminsOnly: "Only show admins can plan rehearsals",
  adminsOnlyWhy: "You can see and answer them on the Rehearsals tab.",
  showOver: "This show is over",
  /** `mayMove`: the reader may give it a new date. */
  showOverWhy: ({
    show,
    day: d,
    mayMove,
  }: {
    show: string
    day: Day
    mayMove: boolean
  }) =>
    `${show} was on ${day(d)} ${d.year}. ${mayMove ? "If it has moved, change its date to plan more rehearsals." : "If it has moved, ask a club admin to change the date."}`,
  changeDate: "Change the date",
  gone: "This rehearsal isn't available",
  goneWhy: "It may have been cancelled.",

  /** Under the title: which show it is for. */
  forShow: ({ show, days }: { show: string; days: number }) =>
    `${show}, on stage ${countdown(days)}`,
  forShowOver: ({ show }: { show: string }) => `${show}, which is over`,

  save: "Save changes",
  book: "Plan rehearsal",
  discard: "Discard changes",
  removeThis: {
    cancel: "Cancel this rehearsal",
    delete: "Delete this rehearsal",
  },
  alreadyBooked: "This rehearsal is already planned",
  notSaved: "Couldn't save the rehearsal.",
  draftKept: "Your unsaved changes are still here",
  startOver: "Start over",

  /** The page after saving. */
  saved: {
    planned: "Rehearsal planned",
    newTime: "Rehearsal moved",
    /** At the same time in another place. */
    newPlace: "Place changed",
    changed: "Changes saved",
    text: "Everyone who's needed can see it in Lossify. Tell them in your group chat too.",
    /** Opens the form again for one like it. */
    another: "Plan another one",
  },

  songs: {
    question: "Which songs?",
    who: "Who is it for?",
    pick: "Choose songs",
    everyone: "Everyone",
    everyoneText: (people: number) => {
      if (people === 0) return "This show has no people yet."
      return people === 1
        ? "There's only one person in this show. They're needed the whole time."
        : `${people === 2 ? "Both" : `All ${people}`} people in the show are needed the whole time. Good for a run-through.`
    },
    noLineup: ({ lineup }: { lineup: Wrap }) =>
      say`The setlist is empty. ${lineup("Add songs")} first, or choose “Everyone”.`,
    fromLineup: "Songs from the setlist",
    nobodyOnIt: "Nobody yet",
    /** How many rehearsals the song is in. */
    bookedIn: (rehearsals: number) =>
      rehearsals === 0
        ? "Not in a rehearsal yet"
        : `In ${count(rehearsals, "rehearsal")}`,
    /** Beside it: of one or more of them the time is still being chosen. `isOnly`: it is in no other. */
    choosing: ({ isOnly }: { isOnly: boolean }): string =>
      isOnly ? "Time being chosen" : "one more time being chosen",
    /** The same, without the one that is being changed. */
    bookedInOther: (rehearsals: number) =>
      rehearsals === 0
        ? "Not in another rehearsal yet"
        : `In ${count(rehearsals, "other rehearsal")}`,
    leftLineup: (songs: number) =>
      songs === 1
        ? "1 song isn't in the setlist any more. Saving removes it from this rehearsal."
        : `${songs} songs aren't in the setlist any more. Saving removes them from this rehearsal.`,
  },

  order: {
    title: "Running order",
    /** While it is folded away on a phone. */
    why: "Decides who comes first and who can leave early.",
    lessWaiting: "Shorten the waits",
    /** `minutes`: added up over everyone, on whole five minutes. 0 when it is only a little. */
    shortened: ({ minutes: n }: { minutes: number }) =>
      n === 0
        ? "Order changed. People wait a little less."
        : `Order changed. People wait ${minutes(n)} less in total.`,
    alreadyBest: "This order already has the least waiting.",
    instructions:
      "Press space to pick up the song, the arrow keys to move it, space again to drop it, Escape to cancel.",
    pickedUp: ({ song, place, all }: Place) =>
      `Picked up ${song}, number ${place} of ${all}.`,
    over: ({ song, place, all }: Place) =>
      `${song} would be number ${place} of ${all}.`,
    moved: ({ song, place, all }: Place) =>
      `${song} is now number ${place} of ${all}.`,
    stays: ({ song, place, all }: Place) =>
      `${song} stays number ${place} of ${all}.`,
    drag: ({ song }: { song: string }) => `Move ${song}`,
    moveUp: ({ song }: { song: string }) => `Move ${song} up`,
    moveDown: ({ song }: { song: string }) => `Move ${song} down`,
  },

  when: {
    question: "When?",
    howLong: "How long?",
    betterTime: "Find a better time",
    date: "Date",
    start: "Start",
    end: "End",
    /** Someone has answered already, and the time or the place on the form is another one now. */
    askedAgain: (people: number) =>
      `${count(people, "person", "people")} ${people === 1 ? "has" : "have"} answered. If you change the time or place, they'll be asked again.`,
  },

  times: {
    /** Over the two ways to do it. */
    find: "Find a time",
    best: "Best times",
    everyHour: "Every hour",
    /** Over the best ones. `untilShow`: the days that were looked at end with the show. Otherwise they are the next two weeks. */
    bestOf: (untilShow: boolean) =>
      `When most people are free ${untilShow ? "before the show" : "in the next 14 days"}`,
    songsFirst: "Choose songs first to see when most people are free.",
    notLoaded: "Couldn't load free time. You can still choose a time yourself.",
    nobodyMarked: (untilShow: boolean) =>
      `Nobody has marked free time ${untilShow ? "before the show" : "for the next two weeks"} yet. Remind everyone, or choose a time yourself.`,
    none: (untilShow: boolean) =>
      `Nobody is free long enough ${untilShow ? "before the show" : "in the next two weeks"}. Try a shorter rehearsal, or choose a time yourself.`,
    someUnknown: ({
      unknown,
      called: all,
    }: {
      unknown: number
      called: number
    }): ReactNode =>
      `${unknown} of the ${all} people needed ${unknown === 1 ? "hasn't" : "haven't"} marked free time, so it isn't clear if they can come.`,
    free: ({ free, called: all }: { free: number; called: number }) =>
      `${free} of ${all} free`,
    more: (times: number) => `Show ${times} more`,
    /** Under a time, one sentence for each reason. */
    everyone: "Everyone is free.",
    otherTimes: ({ names }: { names: string[] }) =>
      `${first(names, NAMED)} marked other times.`,
    notThatWeek: ({ names }: { names: string[] }) =>
      `${first(names, NAMED)} ${names.length === 1 ? "hasn't" : "haven't"} marked that week.`,
    elsewhere: ({ names }: { names: string[] }) =>
      `${first(names, NAMED)} ${names.length === 1 ? "is" : "are"} at another rehearsal.`,
    /** There is more room than the rehearsal takes, and nobody is missing. */
    anyTime: ({ from, to }: { from: string; to: string }) =>
      `Any time from ${from} to ${to} works.`,
    /** There is more room, but someone is missing. */
    sameFree: ({
      people,
      from,
      to,
    }: {
      people: number
      from: string
      to: string
    }) =>
      `The same ${people === 1 ? "person is" : `${people} people are`} free from ${from} to ${to}.`,
  },

  /** One week in numbers: how many of the people needed are free in every hour. */
  hours: {
    /** Under a week: people who have marked nothing in it. */
    missing: (people: number) => `${people} not sure`,
    /** Only spoken, for the tick on a week. */
    chosenWeek: "has the chosen time",
    best: "Most people free",
    none: "Nobody is free long enough. Try a shorter rehearsal, or choose a time yourself.",
    how: "The number is how many people are free for all of that time. Choose an hour on the left to see its half hours.",
    /** Only spoken. */
    howByKeyboard:
      "Use the arrow keys to move, Page Up and Page Down for the next part of the day, and space to choose where the rehearsal starts. Home leads to the hour at the start of the row, and space opens its half hours.",
    planned: "Rehearsal already planned",
    /** Only spoken, for one hour. `from`: "17:30" when it has begun. */
    cell: ({
      day: d,
      from,
      to,
      free,
      isPlanned,
    }: {
      day: Day
      from: string
      to: string
      free: number
      isPlanned: boolean
    }) =>
      `${day(d)}, ${from}–${to}, ${free} free${isPlanned ? ", rehearsal already planned" : ""}`,
    over: "over",
    afterShow: "after the show",
    someUnknown: ({
      unknown,
      called: all,
      week,
    }: {
      unknown: number
      called: number
      week: WeekOf
    }): ReactNode =>
      `${unknown} of ${count(all, "person", "people")} ${unknown === 1 ? "hasn't" : "haven't"} marked free time for ${ofWeek(week)}.`,
    nobody: ({ week }: { week: WeekOf }) =>
      `Nobody has marked free time for ${ofWeek(week)}. Remind everyone, or choose a time yourself.`,
  },

  where: {
    question: "Where?",
    place: "Place",
    recent: "Recent places",
    note: "Note (optional)",
    noteExample: "Run-through, bring your own cables",
  },

  /** Beside the form: what the choices mean for people. */
  who: {
    title: "Who can come",
    people: "People needed",
    noTime: "No time yet",
    called,
    /** `aside` hides the length where there is hardly any room. */
    calledFor: ({
      people,
      minutes: n,
      aside,
    }: {
      people: number
      minutes: number
      aside: Wrap
    }) =>
      people === 0
        ? called(0)
        : say`${called(people)}${aside(`, ${minutes(n)}`)}`,
    /** How many, in one line: "11 free, 1 marked other times, 2 not sure" */
    free: (people: number) => `${people || "Nobody"} free`,
    cannot: (people: number) => `${people} can't make it`,
    otherTimes: (people: number) => `${people} marked other times`,
    unsure: (people: number) => `${people} not sure`,
    seeWhoComes: "See who can come",
    /** As long as there is no time. */
    seeWho: "See who",
    pickSongs: "Choose songs to see who's needed.",
    groups: {
      cannot: "Can't make it",
      "other-times": "Marked other times",
      unsure: "Not sure",
      can: "Can make it",
    },
    said: {
      yes: "Said they're coming",
      late: "Said they'll be late",
      no: "Said they can't come",
    },
    /** `show`: undefined when the reader cannot open that show. */
    elsewhere: ({ show, time }: { show: string | undefined; time: string }) =>
      `At ${show ? `the ${show} rehearsal` : "another rehearsal"}, ${time}`,
    freeForSongs: "Free for their songs only",
    /** What somebody has marked instead, on the day of the rehearsal. */
    freeFrom: ({ time }: { time: string }) => `Free from ${time}`,
    freeUntil: ({ time }: { time: string }) => `Free until ${time}`,
    freeThatDay: ({ times }: { times: string[] }) =>
      `Free ${all(times.map(unbroken))} that day`,
    notThatDay: "Nothing marked on this day",
    wholeTime: "Whole time",
    someone: "Former member",
  },
}
