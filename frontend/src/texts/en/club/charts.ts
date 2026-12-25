import type { ReactNode } from "react"

import type { InsightScope, StatsRange } from "@/contracts/api"
import type { Day } from "@/texts/day"
import {
  all,
  atStart,
  count,
  countdown,
  day,
  first as firstOf,
  month,
  number,
  span,
  weekdayFull,
} from "@/texts/en/words"
import { say } from "@/texts/say"

/** What the bars over time cover: the last `bins` weeks or months, with the running one. */
export interface Period {
  range: StatsRange
  bins: number
}
/** `shows`: only what the reader runs. */
interface Scope {
  scope: InsightScope
}
/** A bar by its name: "2 to 8 Nov". `running`: its week or month is not over, so its numbers can still grow. */
interface Bar {
  name: string
  running: boolean
}

const people = (n: number) => count(n, "person", "people")
const upcoming = (scope: InsightScope) =>
  scope === "shows" ? "your upcoming shows" : "the upcoming shows"
const inYourShows = (scope: InsightScope) =>
  scope === "shows" ? " in your shows" : ""
const ofYourShows = (scope: InsightScope) =>
  scope === "shows" ? " of your shows" : ""
/** "this week", "the last 8 weeks" */
const last = ({ range, bins }: Period) =>
  bins === 1 ? `this ${range.slice(0, -1)}` : `the last ${bins} ${range}`
/** "this week", "in the last 8 weeks" */
const during = (period: Period) =>
  `${period.bins === 1 ? "" : "in "}${last(period)}`
const thereWere = (n: number) =>
  `There ${n === 1 ? "was" : "were"} ${count(n, "rehearsal")}`

/**
 * The charts of the club. Every chart is a question, its answer in a few words (`headline`, in poster type), one or two
 * sentences (`text`) and in small print what the numbers count or whom they leave out (`note`). Without a headline there
 * is nothing to draw, and the text says why.
 */
export const charts = {
  what: "the charts",
  rightNow: "Right now",
  overTime: "Over time",
  howFar: "Period",
  weeks: (n: number) => `${n} weeks`,
  months: (n: number) => `${n} months`,
  bars: {
    weeks:
      "Each bar is one week, starting on Monday. The striped bar is this week so far.",
    months: "Each bar is one month. The striped bar is this month so far.",
  } satisfies Record<StatsRange, string>,
  /** Couldn't be loaded. */
  whatPeriod: (period: Period) => `the charts for ${last(period)}`,

  /** No show of the reader has songs ahead. */
  nothingAhead: {
    newClub: "Nothing to show yet",
    noShow: "You have no upcoming shows",
    seeShows: "See all shows",
    /** `need`: what is open there, "The setlist is empty". */
    showNeeds: ({ show, need }: { show: string; need: ReactNode }) =>
      say`${show}: ${need}`,
    why: "These charts use the setlists and parts of upcoming shows.",
  },

  ready: {
    questionOne: "How ready is the show?",
    questionEach: "How ready is each show?",
    /** For the next show. Counted by person and song. */
    headline: ({ ready, total }: { ready: number; total: number }): ReactNode =>
      `${number(ready)} of ${number(total)} ready`,
    everybody: "All ready",
    nobodySaid: "No answers yet",
    text: ({
      show,
      days,
      unsaid,
    }: {
      show: string
      days: number
      unsaid: number
    }) =>
      `${show}, ${countdown(days)}.${
        unsaid === 0
          ? ""
          : ` ${count(unsaid, "answer")} ${unsaid === 1 ? "is" : "are"} still missing.`
      }`,
    textNobodySaid: ({ show, days }: { show: string; days: number }) =>
      `${show}, ${countdown(days)}. People say how ready they are on each song's page.`,
    note: "Someone with 3 songs is counted 3 times.",
    nobodyOnSongs: ({ scope }: Scope) =>
      `Nobody has a song in ${upcoming(scope)} yet. Once people do, this shows how ready they are.`,
    openShows: "Open shows",
    /** Behind a number. */
    legend: {
      ready: "ready",
      nearly: "nearly there",
      learning: "learning",
      unsaid: "no answer",
    },
    whatPeopleSay: "What people say",
    together: (shows: number) =>
      `${shows === 2 ? "Both" : `All ${shows}`} shows together`,
    allShows: (shows: number) => `See all ${shows} shows`,
    caption: "How ready people are, by show",
    head: {
      show: "Show",
      ready: "Ready",
      nearly: "Nearly there",
      learning: "Learning",
      unsaid: "No answer",
    },
    showOn: ({ show, day: d }: { show: string; day: Day }) =>
      `${show}, ${day(d)}`,
  },

  free: {
    question: "When are people free?",
    /** `weekday`: 0 = Sunday. `from`: "19:00" */
    headline: ({
      weekday,
      from,
      to,
    }: {
      weekday: number
      from: string
      to: string
    }) => `${weekdayFull(weekday)}, ${from}–${to}`,
    /**
     * `next`: the next two times that these two hours come, soonest first. Both by themselves, never an average: nobody
     * meets half a person. `booked`: rehearsals at the same time. `members`: everyone who is counted.
     */
    text: ({
      next,
      members,
      scope,
    }: Scope & {
      next: { day: Day; people: number; booked: number }[]
      members: number
    }) => {
      // Someone alone in a new club: nothing to compare yet.
      if (members === 1) return "So far, only 1 person is counted here."
      const everyone = `${people(members)}${inYourShows(scope)}`
      const [first, second] = next[0].people > 0 ? next : next.toReversed()
      const are = first.people === 1 ? "is" : "are"
      const free = `${first.people} of ${everyone} ${are} free on ${day(first.day)}, and ${first.people === second.people ? "as many" : second.people || "nobody"} on ${day(second.day)}.`
      const booked = next.filter((time) => time.booked > 0)
      return [
        free,
        "No other two-hour slot has more people free.",
        booked.length === next.length
          ? "Both days already have a rehearsal at that time."
          : booked.length > 0 &&
            `${day(booked[0].day)} already has ${booked[0].booked === 1 ? "a rehearsal" : `${booked[0].booked} rehearsals`} at that time.`,
      ]
        .filter(Boolean)
        .join(" ")
    },
    note: (missing: number) =>
      `${people(missing)} ${missing === 1 ? "hasn't marked free time and is" : "haven't marked free time and are"} counted as not free.`,
    nobodyMarked: ({ scope, days }: Scope & { days: number }) =>
      `Nobody${inYourShows(scope)} has marked free time for the next ${days} days.`,
    neverTwoHours: ({
      scope,
      days,
      from,
      to,
    }: Scope & { days: number; from: string; to: string }) =>
      `Nobody${inYourShows(scope)} is free for two hours in a row between ${from} and ${to} in the next ${days} days. This only counts from the full hour, for example 19:00–21:00.`,
    /** In the menu under "Plan a rehearsal". */
    planFor: ({ show }: { show: string }) => `For ${show}`,
    tableTitle: (days: number) =>
      `People free for the whole hour, on average over the next ${days} days`,
    hour: "Hour",
    /** Over a column. `n`: 0 = Sunday. */
    weekday: (n: number) => weekdayFull(n).slice(0, 3),
    nobodyFree: ({ from, to }: { from: string; to: string }) =>
      `${from}–${to}, nobody is free`,
    /** Read out behind the number of people. */
    bestTime: ", best time",
  },

  parts: {
    question: "Which parts need more people?",
    everyPart: "Every part has someone",
    everyPartText: ({ scope }: Scope) =>
      `This counts the setlists of ${upcoming(scope)}.`,
    noParts: ({ scope }: Scope) =>
      `No song in ${upcoming(scope)} has parts yet.`,
    /** Enough people, but some songs have nobody on the part yet. */
    choose: ({ part, open }: { part: string; open: number }) =>
      `${count(open, "song")} ${open === 1 ? "needs" : "need"} ${part}`,
    /** `others`: more parts of this kind. */
    chooseText: ({ people: n, others }: { people: number; others: string[] }) =>
      [
        `${people(n)} can do it, so you only have to choose.`,
        others.length > 0 && `Some songs also need ${firstOf(others, 3)}.`,
      ]
        .filter(Boolean)
        .join(" "),
    short: (parts: string[]) => `Not enough people for ${firstOf(parts, 3)}`,
    /** About the shortest part. `open`: songs where nobody is on it. `people`: who can do it. */
    shortText: ({
      part,
      songs,
      open,
      people: n,
    }: {
      part: string
      songs: number
      open: number
      people: number
    }) => {
      const who = n === 0 ? "nobody can do it yet" : `${people(n)} can do it`
      const nobodyOn = () => {
        if (open < songs)
          return `${count(open, "song")} ${open === 1 ? "has" : "have"} nobody yet.`
        return songs === 1
          ? "This song has nobody yet."
          : "None of these songs has anyone yet."
      }
      return `${count(songs, "song")} ${songs === 1 ? "needs" : "need"} ${part}, and ${who}. ${nobodyOn()}`
    },
    shortNote: (songsEach: number) =>
      `Not enough means more than ${count(songsEach, "song")} for each person who can do the part.`,
    fitsNote:
      "This includes people with a similar part, for example Vocals for Backing vocals.",
    findPeople: "Find people",
    legendTitle: "Songs in upcoming setlists, and people who can do the part",
    legend: {
      songs: "songs that need it",
      open: "nobody yet",
      chose: "people who chose it",
      fits: "others who can do it",
    },
    list: "Parts, starting with those that need more people",
    /** Under a part that some songs still need someone for. */
    status: ({
      short,
      open,
      songs,
    }: {
      short: boolean
      open: number
      songs: number
    }) => {
      const missing =
        open === songs ? "nobody yet" : `${count(open, "song")} with nobody yet`
      return short ? `Not enough people, ${missing}` : atStart(missing)
    },
    nobodyCan: "Nobody yet",
    allParts: (parts: number) => `Show all ${parts} parts`,
    caption: "Songs that need a part, and people who can do it",
    head: {
      part: "Part",
      songs: "Songs that need it",
      open: "Nobody yet",
      people: "People who can do it",
      chose: "Of these, chose it",
    },
  },

  load: {
    question: "Who has a lot of songs?",
    /** `people` have `many` songs or more. */
    headline: ({ people: n, many }: { people: number; many: number }) =>
      `${n === 0 ? "Nobody has" : `${people(n)} ${n === 1 ? "has" : "have"}`} ${many} or more songs`,
    /** `names`: whoever has the most songs. `shows`: how many shows the songs of the first one are in. */
    text: ({
      names,
      songs,
      shows,
      without,
      scope,
    }: Scope & {
      names: string[]
      songs: number
      shows: number
      without: number
    }) => {
      const most = () => {
        if (names.length === 1)
          return `${names[0]} has ${songs}${shows > 1 ? `, in ${shows} shows` : ""}.`
        if (songs === 1) return "Everyone with a song has 1."
        return names.length === 2
          ? `${all(names)} have ${songs} each.`
          : `${people(names.length)} have ${songs}, more than anyone else.`
      }
      return without === 0
        ? most()
        : `${most()} ${people(without)}${inYourShows(scope)} ${without === 1 ? "doesn't" : "don't"} have a song yet.`
    },
    nobody: ({ scope }: Scope) =>
      `Nobody has a song in ${upcoming(scope)} yet.`,
    /** Those a short list leaves out. `least`, `most`: how many songs they have. */
    rest: ({
      people: n,
      least,
      most,
    }: {
      people: number
      least: number
      most: number
    }) => {
      const songs =
        most === least
          ? count(most, "song")
          : `${least} ${most - least === 1 ? "or" : "to"} ${count(most, "song")}`
      return `${number(n)} more ${n === 1 ? "person has" : "people have"} ${songs}${n === 1 ? "" : " each"}. The table shows everyone.`
    },
    seeWithoutSong: "See who doesn't have a song",
    list: "People with the most songs",
    inShows: (shows: number) => `In ${shows} shows`,
    caption: "Songs in upcoming shows for each person",
    head: { person: "Person", songs: "Songs", shows: "Shows" },
  },

  /** Names of the bars over time. */
  time: {
    /** Over the first column of the table. */
    head: { weeks: "Week", months: "Month" } satisfies Record<
      StatsRange,
      string
    >,
    week: ({ first, last }: { first: Day; last: Day }) => span(first, last),
    running: {
      weeks: "This week so far",
      months: "This month so far",
    } satisfies Record<StatsRange, string>,
    /** Under a bar, with room for five letters. `opens`: the first week of a month. */
    now: "Now",
    weekTick: ({ first }: { first: Day; opens: boolean }) => String(first.day),
    monthTick: ({ first }: { first: Day }) => month(first),
    /** On a second line, where a new month starts. */
    weekGroup: ({ first }: { first: Day }) => month(first),
  },

  rehearsals: {
    question: "Can people come to rehearsals?",
    /** Counted by person and rehearsal. `came` has those who came late in it. */
    headline: ({
      came,
      called,
    }: {
      came: number
      called: number
    }): ReactNode =>
      came === 0
        ? "Nobody said they could come"
        : `People could come ${number(came)} of ${count(called, "time")}`,
    everybody: "Everyone could come, every time",
    text: ({
      rehearsals,
      period,
      scope,
      yes,
      late,
      no,
      silent,
    }: Scope & {
      rehearsals: number
      period: Period
      yes: number
      late: number
      no: number
      silent: number
    }) => {
      const times = (n: number) => (n === 1 ? "once" : count(n, "time"))
      const said = [
        late > 0 &&
          `said they'd be late ${yes === 0 && late > 1 ? "all " : ""}${times(late)}`,
        no > 0 && `couldn't come ${times(no)}`,
        silent > 0 && `didn't answer ${times(silent)}`,
      ].filter((part) => part !== false)
      return `This covers ${count(rehearsals, "rehearsal")}${ofYourShows(scope)} ${during(period)}.${said.length > 0 ? ` People ${all(said)}.` : ""}`
    },
    note: "Someone who was needed at 3 rehearsals is counted 3 times. This goes by who has which part today.",
    none: ({ period, scope }: Scope & { period: Period }) =>
      `There were no rehearsals${ofYourShows(scope)} ${during(period)}.`,
    nobodyCalled: ({
      rehearsals,
      period,
      scope,
    }: Scope & { rehearsals: number; period: Period }) =>
      `${thereWere(rehearsals)}${ofYourShows(scope)} ${during(period)}, but nobody was needed at ${rehearsals === 1 ? "it" : "them"}.`,
    nobodySaid: ({
      rehearsals,
      period,
      scope,
    }: Scope & { rehearsals: number; period: Period }) =>
      `${thereWere(rehearsals)}${ofYourShows(scope)} ${during(period)}, but nobody answered. The answers people give on Home appear here.`,
    /** Behind a number. */
    legend: {
      yes: "coming",
      late: "late",
      no: "can't come",
      silent: "no answer",
    },
    caption: (period: Period) => `Answers to rehearsals ${during(period)}`,
    head: {
      yes: "Coming",
      late: "Late",
      no: "Can't come",
      silent: "No answer",
      rehearsals: "Rehearsals",
    },
    /** Above the bars, all of them together. */
    together: ({
      period,
      rehearsals,
    }: {
      period: Period
      rehearsals: number
    }) => `${atStart(last(period))}, ${count(rehearsals, "rehearsal")}`,
    /** One bar. `called`: how many people. */
    bar: ({
      name,
      rehearsals,
      called,
    }: Bar & { rehearsals: number; called: number }) => {
      if (rehearsals === 0) return `${name}, no rehearsals`
      return `${name}, ${count(rehearsals, "rehearsal")}${called === 0 ? ", nobody needed" : ""}`
    },
  },

  joined: {
    question: "Are new people joining?",
    headline: (joined: number) => `${people(joined)} joined`,
    /** `total`: everyone in the club now. */
    text: ({ period, total }: { period: Period; total: number }) =>
      `That's ${during(period)}. The club has ${count(total, "member")}.`,
    note: "People who have left since aren't counted.",
    nobody: ({ period, total }: { period: Period; total: number }) =>
      `Nobody joined ${during(period)}. The club has ${count(total, "member")}.`,
    /** The founder is no news. */
    onlyYou: "You're the only member so far.",
    caption: (period: Period) => `People who joined ${during(period)}`,
    head: { joined: "Joined", total: "In the club by then" },
    together: {
      weeks: "People who joined, by week",
      months: "People who joined, by month",
    } satisfies Record<StatsRange, string>,
    /** One bar. `total`: how many were in the club at its end. */
    bar: ({ name, joined, total }: Bar & { joined: number; total: number }) =>
      `${name}: ${joined === 0 ? "nobody" : joined} joined, ${people(total)} in the club`,
  },

  ai: {
    question: "How much do we use Lossify AI?",
    headline: (messages: number) => count(messages, "message"),
    /** `people`: 0 when all of them have deleted their chats. Their messages still count. */
    text: ({ people: n, period }: { people: number; period: Period }) =>
      `That's ${n === 0 ? "" : `from ${people(n)} `}${during(period)}.`,
    note: "This page only shows numbers, not who asked or what they asked.",
    nobody: (period: Period) => `Nobody used Lossify AI ${during(period)}.`,
    /** `percent`: whole ones, never more than were used. */
    allowance: ({ percent }: { percent: number }) =>
      `The club has used ${percent}% of the server's AI limit for this month.`,
    allowanceUnderOne:
      "The club has used less than 1% of the server's AI limit for this month.",
    allowanceGone:
      "Lossify AI has reached its limit for this month. You can use it again next month.",
    caption: (period: Period) => `Messages to Lossify AI ${during(period)}`,
    head: { messages: "Messages" },
    together: {
      weeks: "Messages, by week",
      months: "Messages, by month",
    } satisfies Record<StatsRange, string>,
    bar: ({ name, messages }: Bar & { messages: number }) =>
      `${name}: ${messages === 0 ? "no messages" : count(messages, "message")}`,
  },
}
