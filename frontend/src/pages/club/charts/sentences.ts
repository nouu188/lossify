import type { ReactNode } from "react"

import type {
  ClubStatsDto,
  InsightScope,
  ReadinessCountDto,
  StatsJoinedBinDto,
  StatsLoadDto,
  StatsPartDto,
  StatsReadinessDto,
  StatsRehearsalBinDto,
} from "@/contracts/api"
import { FREE_DAYS_AHEAD, FREE_HOURS } from "@/contracts/constants"
import type { Formatter } from "@/lib/format"
import type { ClubTexts } from "@/texts/en/club"
import type { Period } from "@/texts/en/club/charts"

type Texts = ClubTexts["charts"]

/** What a chart says, in words. Every number in it comes from the data; nothing is rounded up or guessed. */
export interface Answer {
  /** The answer itself, short enough for poster type. Missing: there is nothing to draw yet, and `text` says why. */
  headline?: ReactNode
  text: string
  /** What the numbers count, or whom they leave out. */
  note?: string
}

export const sayingOf = (c: ReadinessCountDto) =>
  c.ready + c.nearly + c.learning + c.unsaid

export function readinessAnswer(
  { ready: t }: Texts,
  shows: StatsReadinessDto[],
  scope: InsightScope,
  daysUntil: Formatter["daysUntil"]
): Answer {
  const next = shows[0]
  if (!next) return { text: t.nobodyOnSongs({ scope }) }
  const total = sayingOf(next)
  // Answers, not people: the overview counts the people, and somebody on three songs owes three.
  const { ready, unsaid } = next
  const show = { show: next.name, days: daysUntil(next.eventAt) }
  if (unsaid === total)
    return {
      headline: t.nobodySaid,
      text: t.textNobodySaid(show),
      note: t.note,
    }
  return {
    headline: ready === total ? t.everybody : t.headline({ ready, total }),
    text: t.text({ ...show, unsaid }),
    note: t.note,
  }
}

/** 8 → "08:00" */
export const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`

type FreeTime = Pick<ClubStatsDto, "freeTime" | "scope">
type NextTime = NonNullable<ClubStatsDto["freeTime"]["best"]>["next"][number]

export function freeTimeAnswer(
  { free: t }: Texts,
  { freeTime: { best, marked, people }, scope }: FreeTime,
  dayOf: Formatter["dayOf"]
): Answer {
  const days = FREE_DAYS_AHEAD
  if (marked === 0) return { text: t.nobodyMarked({ scope, days }) }
  if (!best)
    return {
      text: t.neverTwoHours({
        scope,
        days,
        from: clock(FREE_HOURS.from),
        to: clock(FREE_HOURS.to),
      }),
    }
  const missing = people - marked
  return {
    headline: t.headline({
      weekday: best.weekday % 7,
      from: clock(best.fromHour),
      to: clock(best.toHour),
    }),
    text: t.text({
      next: best.next.map(({ startsAt, people, booked }) => ({
        day: dayOf(startsAt),
        people,
        booked,
      })),
      members: people,
      scope,
    }),
    note: missing > 0 ? t.note(missing) : undefined,
  }
}

/** When to plan the next rehearsal: at the best time, on the first day without one if there is such a day. */
export function timeToPlan(next: NextTime[]): string {
  const days = next.filter((time) => time.people > 0)
  return (days.find((time) => time.booked === 0) ?? days[0]).startsAt
}

/** With more songs than this for each person, a part is short. */
const SONGS_EACH = 3

/** Somebody is still missing, and there are not enough people to share the songs. */
export const isShort = (part: StatsPartDto) =>
  part.open > 0 && part.songs > SONGS_EACH * part.people

/** Parts that songs need, short ones first, and of those the one with the most songs for each person. */
export function partsByNeed(parts: StatsPartDto[]): StatsPartDto[] {
  const songsEach = (p: StatsPartDto) =>
    p.people === 0 ? Infinity : p.songs / p.people
  const order = (a: number, b: number) => (a === b ? 0 : b > a ? 1 : -1)
  return parts
    .filter((p) => p.songs > 0)
    .sort(
      (a, b) =>
        Number(isShort(b)) - Number(isShort(a)) ||
        (isShort(a) ? order(songsEach(a), songsEach(b)) : 0) ||
        b.open - a.open ||
        b.songs - a.songs
    )
}

export function partsAnswer(
  { parts: t }: Texts,
  parts: StatsPartDto[],
  scope: InsightScope
): Answer {
  const needed = partsByNeed(parts)
  if (needed.length === 0) return { text: t.noParts({ scope }) }
  const [first] = needed
  const names = (list: StatsPartDto[]) => list.map((p) => p.name)
  const fits = needed.some((p) => p.people > p.chose) ? t.fitsNote : undefined

  if (first.open === 0)
    return {
      headline: t.everyPart,
      text: t.everyPartText({ scope }),
      note: fits,
    }

  if (!isShort(first))
    return {
      headline: t.choose({ part: first.name, open: first.open }),
      text: t.chooseText({
        people: first.people,
        others: names(needed.slice(1).filter((p) => p.open > 0)),
      }),
      note: fits,
    }

  const { name: part, songs, open, people } = first
  return {
    headline: t.short(names(needed.filter(isShort))),
    text: t.shortText({ part, songs, open, people }),
    note: [t.shortNote(SONGS_EACH), fits].filter(Boolean).join(" "),
  }
}

/** From here on somebody is on many songs. */
const MANY = 5

export function loadAnswer(
  { load: t }: Texts,
  load: StatsLoadDto[],
  withoutSong: number,
  scope: InsightScope
): Answer {
  const [top] = load
  if (!top) return { text: t.nobody({ scope }) }
  return {
    headline: t.headline({
      people: load.filter((p) => p.songs >= MANY).length,
      many: MANY,
    }),
    text: t.text({
      names: load.filter((p) => p.songs === top.songs).map((p) => p.name),
      songs: top.songs,
      shows: top.shows.length,
      without: withoutSong,
      scope,
    }),
  }
}

/** The people a short list leaves out, most songs first. */
export const restSentence = ({ load: t }: Texts, rest: StatsLoadDto[]) =>
  t.rest({
    people: rest.length,
    least: rest[rest.length - 1].songs,
    most: rest[0].songs,
  })

const sumOf = <T>(rows: T[], pick: (row: T) => number) =>
  rows.reduce((sum, row) => sum + pick(row), 0)

export const answersOf = (b: StatsRehearsalBinDto) =>
  b.yes + b.late + b.no + b.silent

export function rehearsalsAnswer(
  { rehearsals: t }: Texts,
  bins: StatsRehearsalBinDto[],
  period: Period,
  scope: InsightScope
): Answer {
  const rehearsals = sumOf(bins, (b) => b.rehearsals)
  if (rehearsals === 0) return { text: t.none({ period, scope }) }
  const called = sumOf(bins, answersOf)
  if (called === 0)
    return { text: t.nobodyCalled({ rehearsals, period, scope }) }

  const [yes, late, no, silent] = (
    ["yes", "late", "no", "silent"] as const
  ).map((key) => sumOf(bins, (b) => b[key]))
  if (silent === called)
    return { text: t.nobodySaid({ rehearsals, period, scope }) }
  const came = yes + late
  return {
    headline: came === called ? t.everybody : t.headline({ came, called }),
    text: t.text({ rehearsals, period, scope, yes, late, no, silent }),
    note: t.note,
  }
}

export function joinedAnswer(
  { joined: t }: Texts,
  bins: StatsJoinedBinDto[],
  period: Period
): Answer {
  const joined = sumOf(bins, (b) => b.joined)
  const total = bins[bins.length - 1]?.total ?? 0
  // The founder is no news.
  if (total <= 1) return { text: t.onlyYou }
  if (joined === 0) return { text: t.nobody({ period, total }) }
  return {
    headline: t.headline(joined),
    text: t.text({ period, total }),
    note: t.note,
  }
}

export function aiAnswer(
  { ai: t }: Texts,
  { bins, people }: NonNullable<ClubStatsDto["ai"]>,
  period: Period
): Answer {
  const messages = sumOf(bins, (b) => b.messages)
  if (messages === 0) return { text: t.nobody(period) }
  return {
    headline: t.headline(messages),
    text: t.text({ people, period }),
    note: t.note,
  }
}

/** Whole percents, never more than were used. */
export function allowanceSentence({ ai: t }: Texts, share: number): string {
  if (share >= 1) return t.allowanceGone
  const percent = Math.floor(share * 100)
  return percent === 0 ? t.allowanceUnderOne : t.allowance({ percent })
}
