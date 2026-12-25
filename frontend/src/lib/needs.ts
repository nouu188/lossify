import type { ReactNode } from "react"

import type {
  ClubOverviewDto,
  OverviewClashDto,
  OverviewPollDto,
  OverviewRehearsalDto,
  OverviewShowDto,
  PersonRefDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { FREE_DAYS_AHEAD } from "@/contracts/constants"
import {
  byName,
  whyDue,
  zonedToInstant,
  type DueReason,
} from "@/contracts/logic"
import { rehearsalAnswers } from "@/lib/answer-summary"
import { chatLinks } from "@/lib/chat-links"
import {
  buildAnswerReminder,
  buildAvailabilityReminder,
  buildGearReminder,
  buildPartsReminder,
  buildPollReminder,
} from "@/lib/chat-messages"
import type { Formatter } from "@/lib/format"
import { pollNameInside, pollNameSent } from "@/lib/polls"
import { isOn } from "@/lib/rehearsal-now"
import type { Texts } from "@/texts"
import type { Who } from "@/texts/values"

/**
 * What needs the people who run shows, in words, most urgent first. One source for the club's overview and for Home.
 * The words themselves are in src/texts/<language>/core/needs.ts.
 */

/**
 * How many days before the show each thing should be settled, because something else has to wait for it: somebody
 * chosen for a song still has to learn it, and only then is a rehearsal worth it. For `clash`, `answers` and `asked`: before
 * the rehearsal. Who has to be in two places cannot answer yet, so the clash comes first. For `choosing`: before the day
 * until which people were asked to answer.
 */
const LEAD_DAYS = {
  lineup: 42,
  crew: 40,
  people: 28,
  rehearse: 21,
  "free-time": 20,
  incomplete: 18,
  clash: 10,
  answers: 7,
  asked: 10,
  choosing: 3,
  gear: 11,
  "gear-answers": 5,
}
/**
 * Before the day everything has to be there: whoever is asked last still has to borrow it, and whoever forgot to answer
 * has to be asked again.
 */
const GEAR_SPARE_DAYS = { gear: 3, "gear-answers": 2 }
/** Those who have answered no time are reminded from the day before the answers are due. */
const REMIND_DAYS = 1
type DatedKind = keyof typeof LEAD_DAYS

/** Nothing sets a date for these. Up to 1 it is worth doing now, above 1 it can wait. */
const UNDATED = {
  /** Before everything else, for as long as it lasts. */
  now: -1,
  /** People wait for the time of a rehearsal, and nothing else has to happen before it is set. */
  settle: 0,
  /** Somebody looks at a page that says "waiting", and hears nothing until then. */
  requests: 0.3,
  "no-show": 0.8,
  reported: 0.9,
  "no-parts": 2,
  "in-no-show": 2.5,
  invited: 3,
}

export type NeedAction =
  | { label: string; to: string }
  /** A reminder with the names, for the group chat. */
  | { copy: string }

export interface Need {
  kind: DatedKind | "gear-day" | keyof typeof UNDATED
  /** null: it is about the club, or about several shows. */
  show: SpaceSummaryDto | null
  /** What is open. */
  title: ReactNode
  /** Why it matters now, or what doing it brings. */
  why: string
  action: NeedAction
  /** Which rehearsal, where a show can have the same need twice. */
  about?: string
  /** Whose free time the reader can fill in, besides the reminder. Without the reader. */
  fill?: PersonRefDto[]
  /** Where the people it is about are listed, when the action is a message to them. */
  who?: string
  /** The reader is among those who have not answered for this rehearsal, and can do it right there. */
  reply?: OverviewRehearsalDto & { spaceId: string }
  /** The time left, as a share of the time it takes. 0: today. Above 1: it can wait. */
  urgency: number
}

export interface NeedContext {
  now: number
  format: Formatter
  meId: string | null
}

const startOf = (ymd: string, timeZone: string) =>
  zonedToInstant(ymd, "00:00", timeZone).toISOString()

export const canWait = ({ urgency }: Pick<Need, "urgency">) => urgency > 1

type Words = Pick<Need, "title" | "why" | "urgency">

/** What the songs of a show still need. A show's lineup says it in these words and in this order too. */
export function songsNeed(
  t: Texts,
  kind: "people" | "rehearse" | "incomplete",
  /** How many of them. */
  open: number,
  {
    songs,
    daysLeft,
    isBooked,
  }: {
    /** In the lineup. */
    songs: number
    daysLeft: number
    /** Any rehearsal lies ahead. */
    isBooked: boolean
  }
): Words {
  const urgency = daysLeft / LEAD_DAYS[kind]
  switch (kind) {
    case "people": {
      const { title, whyToday, whySoon, whyLater } = t.needs.people
      return {
        title: title({ open, songs }),
        why: daysLeft === 0 ? whyToday : urgency <= 1 ? whySoon : whyLater,
        urgency,
      }
    }
    case "rehearse": {
      const { title, noneAhead, why } = t.needs.rehearse
      return {
        title: isBooked ? title(open) : noneAhead,
        why: why(open),
        urgency,
      }
    }
    case "incomplete": {
      const { title, why } = t.needs.incomplete
      return { title: title(open), why: why(open), urgency }
    }
  }
}

/** On the day itself there is nothing left to plan or to practise. */
export const canStillPlan = (daysLeft: number) => daysLeft > 0

/** People are asked when they are free only while a song has no rehearsal: without one, nobody needs to know. */
export const asksForFreeTime = (notRehearsed: number, daysLeft: number) =>
  canStillPlan(daysLeft) && notRehearsed > 0

const gearUrgency = (kind: keyof typeof GEAR_SPARE_DAYS, daysToBring: number) =>
  Math.max(0, daysToBring - GEAR_SPARE_DAYS[kind]) / LEAD_DAYS[kind]

/** Those who have not said whether they can bring their things. `daysToBring`: until everything has to be there. */
export const asksForGearAnswers = (daysToBring: number) =>
  daysToBring > 0 &&
  !canWait({ urgency: gearUrgency("gear-answers", daysToBring) })

/**
 * What the list of things to bring still needs: people, and from the day everything has to be there a look at what has
 * arrived. A show's lineup says it in these words too.
 */
export function gearNeed(
  t: Texts,
  { things, here, nobody }: { things: number; here: number; nobody: string[] },
  daysToBring: number
): (Words & { kind: "gear" | "gear-day"; label: string }) | null {
  if (daysToBring <= 0) {
    if (here === things) return null
    const { title, why, action } = t.needs.gearDay
    return {
      kind: "gear-day",
      title: title({ here, things }),
      why: why({ open: nobody.length }),
      label: action,
      urgency: 0,
    }
  }
  if (nobody.length === 0) return null
  const { title, why, action } = t.needs.gear
  return {
    kind: "gear",
    title: title({ things: nobody }),
    why,
    label: action,
    urgency: gearUrgency("gear", daysToBring),
  }
}

/** The planner needs to know when people are free. */
export const freeTimeNeed = (
  t: Texts,
  people: Who,
  daysLeft: number
): Words => ({
  title: t.needs.freeTime.title(people.names.length + (people.you ? 1 : 0)),
  why: t.needs.freeTime.why({ people, days: FREE_DAYS_AHEAD }),
  urgency: daysLeft / LEAD_DAYS["free-time"],
})

/** Everything that is open in the club or in the caller's shows, what is most pressed for time first. */
export function needsOf(
  t: Texts,
  overview: ClubOverviewDto,
  ctx: NeedContext
): Need[] {
  // The sort is stable: with the same urgency the sooner show and the order inside showNeeds() stay.
  return [
    ...overview.clashes.flatMap((clash) =>
      needOfClash(t, clash, overview, ctx)
    ),
    ...overview.shows.flatMap((show) => needsOfShow(t, show, overview, ctx)),
    ...needOfFreeTime(t, overview, ctx),
    ...needsOfClub(t, overview, ctx),
  ].sort((a, b) => a.urgency - b.urgency)
}

/** The others by name, and whether the reader is one of them. */
function whoOf(people: PersonRefDto[], meId: string | null): Who {
  const others = people.filter((p) => p.memberId !== meId)
  return {
    names: others.map((p) => p.name),
    you: others.length < people.length,
  }
}

/** The same people are called to two rehearsals at once. The one that calls fewer of them is easier to move. */
function needOfClash(
  t: Texts,
  { rehearsals: [move, stay], people }: OverviewClashDto,
  { shows }: ClubOverviewDto,
  { now, format, meId }: NeedContext
): Need[] {
  const showOf = (id: string) => shows.find((s) => s.space.id === id)?.space
  const [show, other] = [showOf(move.spaceId), showOf(stay.spaceId)]
  if (!show || !other) return []
  return [
    {
      kind: "clash",
      show,
      title: t.needs.clash.title({ day: format.dayOf(move.startsAt) }),
      why: t.needs.clash.why({
        people: whoOf(people, meId),
        show: show.name,
        other: show.id === other.id ? null : other.name,
        fewer: move.called < stay.called,
      }),
      action: {
        label: t.needs.clash.action,
        to: `/app/shows/${show.id}/rehearsals/${move.id}/edit`,
      },
      urgency: format.daysUntil(move.startsAt, now) / LEAD_DAYS.clash,
    },
  ]
}

/** Somebody has to be asked. The caller is not in the reminder; when it is only them, they can do it here. */
function askThem(
  people: PersonRefDto[],
  meId: string | null,
  reminder: (names: string[]) => string,
  mine: { label: string; to: string }
) {
  const who = whoOf(people, meId)
  const others = who.names.length > 0
  return {
    people: who,
    onlyMe: who.you && !others,
    action: others ? { copy: reminder(who.names) } : mine,
  }
}

/** The time of a rehearsal is being chosen: somebody has to set it, or to ask those who have said nothing. */
function needOfPoll(
  t: Texts,
  poll: OverviewPollDto,
  show: SpaceSummaryDto,
  { now, format, meId }: NeedContext
): Need[] {
  const { id, startsAt, answerBy, waitingFor, askedBy } = poll
  const at = `/app/shows/${show.id}/rehearsals?answers=${id}`
  const need = (
    kind: Need["kind"],
    fields: Omit<Need, "kind" | "show">
  ): Need[] => [{ kind, show, about: id, ...fields }]

  if (poll.state === "asked")
    return startsAt
      ? need("asked", {
          title: t.needs.asked.title({
            names: askedBy.map((p) => p.name),
            day: format.dayOf(startsAt),
          }),
          why: t.needs.asked.why,
          action: { label: t.needs.asked.action, to: at },
          urgency: format.daysUntil(startsAt, now) / LEAD_DAYS.asked,
        })
      : []

  const name = pollNameInside(t, poll)
  const { people, onlyMe, action } = askThem(
    waitingFor,
    meId,
    (names) =>
      buildPollReminder(t, {
        names,
        showName: show.name,
        name: pollNameSent(t, poll),
        link: chatLinks.rehearsal(show.id, id),
      }),
    { label: t.needs.choosing.action, to: at }
  )

  const due = whyDue(
    { ...poll, waiting: waitingFor.length },
    now,
    format.timeZone
  )
  if (due) {
    const words = t.needs.settle
    const ahead = poll.times.filter((time) => Date.parse(time.startsAt) > now)
    const suits = ahead.find((time) => time.nobodyMissing) ?? ahead[0]
    const why: Record<DueReason, () => string> = {
      "nobody-missing": () =>
        words.nobodyMissing({ day: format.dayOf(suits.startsAt) }),
      "all-answered": () => words.allAnswered,
      "day-over": () => words.dayOver({ people }),
      "first-is-near": () =>
        words.firstIsNear({ days: format.daysUntil(ahead[0].startsAt, now) }),
    }
    return need("settle", {
      title: words.title({ name }),
      why: why[due](),
      action: { label: words.action, to: at },
      urgency: UNDATED.settle,
    })
  }

  // The day begins at midnight in the club, and `daysUntil` counts whole days there.
  const days = format.daysUntil(startOf(answerBy, format.timeZone), now)
  if (waitingFor.length === 0 || days > REMIND_DAYS) return []
  const words = t.needs.choosing
  return need("choosing", {
    title: onlyMe
      ? words.onlyYou({ name })
      : words.title({ people: waitingFor.length, name }),
    why: onlyMe ? words.whyOnlyYou({ days }) : words.why({ days, people }),
    action,
    who: onlyMe ? undefined : at,
    urgency: days / LEAD_DAYS.choosing,
  })
}

function needsOfShow(
  t: Texts,
  item: OverviewShowDto,
  overview: ClubOverviewDto,
  ctx: NeedContext
): Need[] {
  const { now, format, meId } = ctx
  const { space: show } = item
  if (Date.parse(show.eventAt) <= now) return []
  const daysLeft = format.daysUntil(show.eventAt, now)
  const path = `/app/shows/${show.id}`
  const songs = show.lineupCount
  const need = (
    kind: DatedKind,
    fields: Pick<Need, "title" | "why" | "action" | "who" | "reply">,
    days = daysLeft
  ): Need => ({ kind, show, ...fields, urgency: days / LEAD_DAYS[kind] })
  const ofSongs = {
    songs,
    daysLeft,
    isBooked: item.rehearsals.length > 0 || item.polls.length > 0,
  }
  const needs: Need[] = []

  const running = item.rehearsals.find((r) => isOn(r, now))
  if (running)
    needs.push({
      kind: "now",
      show,
      title:
        Date.parse(running.startsAt) <= now
          ? t.needs.running.title
          : t.needs.running.soon({ time: format.time(running.startsAt) }),
      why: t.needs.running.why({
        place: running.location,
        time: format.time(running.endsAt),
        answers: rehearsalAnswers(t, running),
      }),
      action: {
        label: t.needs.running.action,
        to: `${path}/rehearsals?answers=${running.id}`,
      },
      urgency: UNDATED.now,
    })

  needs.push(...item.polls.flatMap((poll) => needOfPoll(t, poll, show, ctx)))

  if (songs === 0) {
    const words = t.needs.lineup
    const ideas = show.ideaCount
    needs.push(
      need("lineup", {
        title: words.title,
        why: ideas > 0 ? words.whyWithIdeas(ideas) : words.why,
        action:
          ideas > 0
            ? { label: words.actionWithIdeas, to: `${path}/ideas` }
            : { label: words.action, to: `${path}/lineup` },
      })
    )
  }

  // Alone in the club there is nobody to add yet.
  if (show.memberCount <= 1 && overview.joined + overview.invited > 1) {
    const { nobody, onlyYou, onlyOne, why, action } = t.needs.crew
    needs.push(
      need("crew", {
        title:
          show.memberCount === 0 ? nobody : show.myRole ? onlyYou : onlyOne,
        why,
        action: { label: action, to: `${path}/people` },
      })
    )
  }

  const daysToBring = format.daysUntil(item.gear.bringBy ?? show.eventAt, now)
  const gear = gearNeed(t, item.gear, daysToBring)
  if (gear) {
    const { label, ...words } = gear
    needs.push({ show, ...words, action: { label, to: `${path}/lineup/gear` } })
  }
  if (item.gear.silent.length > 0 && daysToBring > 0) {
    const words = t.needs.gearAnswers
    const { people, onlyMe, action } = askThem(
      item.gear.silent,
      meId,
      (names) =>
        buildGearReminder(t, {
          names,
          showName: show.name,
          day: format.dayOf(show.eventAt),
          link: chatLinks.gear(show.id),
        }),
      { label: words.action, to: `${path}/lineup/gear` }
    )
    needs.push({
      kind: "gear-answers",
      show,
      title: onlyMe ? words.onlyYou : words.title(item.gear.silent.length),
      why: onlyMe ? words.whyOnlyYou : words.why({ people }),
      action,
      who: onlyMe ? undefined : `${path}/lineup/gear`,
      urgency: gearUrgency("gear-answers", daysToBring),
    })
  }

  if (item.needPeople > 0)
    needs.push({
      kind: "people",
      show,
      ...songsNeed(t, "people", item.needPeople, ofSongs),
      action: {
        label: t.needs.people.action,
        to: `${path}/lineup?todo=unassigned&cast=1`,
      },
    })

  // Nobody can say yes to a rehearsal that has to move first, and nobody is reminded while its time is chosen again.
  const toMove = [
    ...overview.clashes.map(({ rehearsals: [move] }) => move.id),
    ...item.polls.filter((p) => p.state === "open").map((p) => p.id),
  ]
  const next = item.rehearsals.find(
    (r) =>
      r !== running &&
      Date.parse(r.startsAt) > now &&
      r.waitingFor.length > 0 &&
      !toMove.includes(r.id)
  )
  const daysToNext = next ? format.daysUntil(next.startsAt, now) : Infinity
  if (next && daysToNext <= LEAD_DAYS.answers) {
    const words = t.needs.answers
    const { people, onlyMe, action } = askThem(
      next.waitingFor,
      meId,
      (names) =>
        buildAnswerReminder(t, {
          names,
          showName: show.name,
          when: format.when(next.startsAt, next.endsAt),
          link: chatLinks.rehearsals(show.id),
        }),
      { label: words.action, to: `${path}/rehearsals` }
    )
    const day = format.dayOf(next.startsAt)
    const at = { days: daysToNext, time: format.time(next.startsAt) }
    needs.push(
      need(
        "answers",
        {
          title: onlyMe
            ? words.onlyYou({ day })
            : words.title({
                waiting: next.waitingFor.length,
                called: next.called,
                day,
              }),
          why: onlyMe ? words.whyOnlyYou(at) : words.why({ ...at, people }),
          action,
          who: onlyMe ? undefined : `${path}/rehearsals?answers=${next.id}`,
          reply: people.you ? { ...next, spaceId: show.id } : undefined,
        },
        daysToNext
      )
    )
  }

  if (!canStillPlan(daysLeft)) return needs

  if (item.notRehearsed > 0)
    needs.push({
      kind: "rehearse",
      show,
      ...songsNeed(t, "rehearse", item.notRehearsed, ofSongs),
      action: {
        label: t.needs.rehearse.action,
        to: `${path}/rehearsals/new?songs=unplanned`,
      },
    })

  if (item.incomplete > 0)
    needs.push({
      kind: "incomplete",
      show,
      ...songsNeed(t, "incomplete", item.incomplete, ofSongs),
      action: {
        label: t.needs.incomplete.action,
        to: `${path}/lineup?todo=missing-links`,
      },
    })
  return needs
}

/** One question to everybody, however many shows they are in: free time belongs to the person. */
function needOfFreeTime(
  t: Texts,
  { shows }: ClubOverviewDto,
  { now, format, meId }: NeedContext
): Need[] {
  const toPlan = shows.filter(
    ({ space, notRehearsed, noFreeTime }) =>
      noFreeTime.length > 0 &&
      asksForFreeTime(notRehearsed, format.daysUntil(space.eventAt, now))
  )
  if (toPlan.length === 0) return []
  const asked = [
    ...new Map(
      toPlan.flatMap((s) => s.noFreeTime).map((p) => [p.memberId, p])
    ).values(),
  ].sort(byName)
  const words = t.needs.freeTime
  const { people, onlyMe, action } = askThem(
    asked,
    meId,
    (names) =>
      buildAvailabilityReminder(t, {
        names,
        shows: toPlan.map(({ space }) => space.name),
        link: chatLinks.freeTime(),
      }),
    { label: words.action, to: "/app/me#free-time" }
  )
  const soonest = Math.min(
    ...toPlan.map(({ space }) => format.daysUntil(space.eventAt, now))
  )
  return [
    {
      kind: "free-time",
      show: toPlan.length === 1 ? toPlan[0].space : null,
      ...freeTimeNeed(t, people, soonest),
      ...(onlyMe && {
        title: words.onlyYou,
        why: words.whyOnlyYou({ days: FREE_DAYS_AHEAD }),
      }),
      action,
      fill: asked.filter((p) => p.memberId !== meId),
      who:
        !onlyMe && toPlan.length === 1
          ? `/app/shows/${toPlan[0].space.id}/people?only=free`
          : undefined,
    },
  ]
}

function needsOfClub(
  t: Texts,
  overview: ClubOverviewDto,
  { meId }: NeedContext
): Need[] {
  const {
    scope,
    shows,
    requests,
    inNoShow,
    noParts,
    invited,
    reportedAnswers,
  } = overview
  const need = (
    kind: keyof typeof UNDATED,
    fields: Pick<Need, "title" | "why" | "action">
  ): Need => ({ kind, show: null, ...fields, urgency: UNDATED[kind] })
  const needs: Need[] = []

  if (requests > 0) {
    const { title, why, action } = t.needs.requests
    needs.push(
      need("requests", {
        title: title(requests),
        why,
        action: { label: action, to: "/app/club/people#requests" },
      })
    )
  }

  if (reportedAnswers > 0) {
    const { title, why, action } = t.needs.reported
    needs.push(
      need("reported", {
        title: title(reportedAnswers),
        why,
        action: {
          label: action(reportedAnswers),
          to: "/app/club/settings#ai",
        },
      })
    )
  }

  if (scope === "club" && shows.length === 0) {
    const { title, why, action } = t.needs.noShow
    needs.push(
      need("no-show", {
        title,
        why,
        action: { label: action, to: "/app/shows?new=1" },
      })
    )
  }

  if (noParts.length > 0) {
    const words = t.needs.noParts
    const { people, onlyMe, action } = askThem(
      noParts,
      meId,
      (names) => buildPartsReminder(t, { names, link: chatLinks.parts() }),
      { label: words.action, to: "/app/me#parts" }
    )
    needs.push(
      need("no-parts", {
        title: onlyMe ? words.onlyYou : words.title(noParts.length),
        why: onlyMe ? words.whyOnlyYou : words.why({ people }),
        action,
      })
    )
  }

  const idle = inNoShow.filter((p) => p.memberId !== meId)
  if (shows.length > 0 && idle.length > 0) {
    const { title, why, action } = t.needs.inNoShow
    needs.push(
      need("in-no-show", {
        title: title(idle.length),
        why: why({ names: idle.map((p) => p.name) }),
        action: {
          label: action,
          to: "/app/club/people?only=no-show&pick=all#members",
        },
      })
    )
  }

  if (invited > 0) {
    const { title, why, action } = t.needs.invited
    needs.push(
      need("invited", {
        title: title(invited),
        why,
        action: { label: action, to: "/app/club/people?only=invited#members" },
      })
    )
  }
  return needs
}
