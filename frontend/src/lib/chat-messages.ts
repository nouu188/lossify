import type { GearAnswer, Meter, PictureSortDto } from "@/contracts/api"
import { tempoText } from "@/contracts/logic"
import { withNoteBehind } from "@/lib/gear"
import { givenName } from "@/lib/names"
import type { Texts } from "@/texts"
import type { Day, When } from "@/texts/day"
import type { Closing, CopiedGearTime } from "@/texts/en/core/copied"

/**
 * Texts people paste into the club's group chat. The words are in src/texts/<language>/core/copied.ts; here is decided
 * which one fits. One person is greeted by their given name. A group is a group: its names come later and in full, as
 * given names repeat.
 */

export interface RehearsalMessageInput {
  showName: string
  when: When
  location: string
  /** What the coordinator wrote about it: "Run-through", "Bring your own cables". */
  note?: string
  /** Song titles in run order. Ignored when `wholeCast`. */
  songs: string[]
  wholeCast: boolean
  /** Names of the people called. Ignored when `wholeCast`. */
  called: string[]
  link: string
  /** What it was, when it was moved. */
  previous?: { when: When; location: string }
  /** Its time was chosen together, and this is the first one. */
  isJustSet?: boolean
  /** Who has not answered. Left out: nobody is known to have. */
  waiting?: Closing["waiting"]
}

const aboutOf = (input: Omit<RehearsalMessageInput, "when">) => ({
  show: input.showName,
  place: input.location,
  note: input.note ?? "",
  called: input.wholeCast
    ? null
    : {
        songs: input.songs,
        names: input.called,
        given: input.called.length === 1 ? givenName(input.called[0]) : null,
      },
  link: input.link,
})
const valuesOf = (input: RehearsalMessageInput) => ({
  ...aboutOf(input),
  when: input.when,
})

const isSame = (a: When, b: When) =>
  a.time === b.time &&
  a.day.day === b.day.day &&
  a.day.month === b.day.month &&
  a.day.year === b.day.year

/** A new rehearsal, or one that has another time or place now. */
export function buildRehearsalMessage(
  t: Texts,
  input: RehearsalMessageInput
): string {
  const { when, location, previous, isJustSet, waiting } = input
  if (!previous)
    return isJustSet
      ? t.copied.poll.timeSet({ ...valuesOf(input), waiting })
      : t.copied.rehearsal(valuesOf(input))
  return t.copied.rehearsalMoved({
    ...valuesOf(input),
    waiting,
    before: { when: previous.when, place: previous.location },
    newTime: !isSame(when, previous.when),
    newPlace: location !== previous.location,
  })
}

export const buildCancellation = (
  t: Texts,
  input: RehearsalMessageInput
): string => t.copied.rehearsalCancelled(valuesOf(input))

/** While the time of a rehearsal is being chosen. */
export interface PollMessageInput extends Omit<RehearsalMessageInput, "when"> {
  /** `pollName` and `pollNameSent`. */
  name: string
  times: When[]
  /** null: no day was named. */
  answerBy: Day | null
  /** `CopiedPoll.longer` */
  longer?: number
}

/** Asks everybody which times suit them. `now`: when it is, if it has a time already. */
export function buildPollMessage(
  t: Texts,
  { name, times, answerBy, longer, ...input }: PollMessageInput,
  now?: When
): string {
  const { chooseTime, chooseAgain } = t.copied.poll
  const about = { ...aboutOf(input), name, times, answerBy, longer }
  return now ? chooseAgain({ ...about, now }) : chooseTime(about)
}

export const buildPollCancellation = (
  t: Texts,
  { name, ...input }: Omit<PollMessageInput, "times" | "answerBy">
): string => t.copied.poll.cancelled({ ...aboutOf(input), name })

/** For people who are needed and have answered no time. `name`: `pollNameSent`. */
export function buildPollReminder(
  t: Texts,
  {
    names,
    showName: show,
    name,
    link,
  }: { names: string[]; showName: string; name: string | null; link: string }
): string {
  const { remindOne, remindSeveral } = t.copied.poll
  return names.length === 1
    ? remindOne({ given: givenName(names[0]), show, name, link })
    : remindSeveral({ names, show, name, link })
}

/** For people who are called but have not said whether they come. */
export function buildAnswerReminder(
  t: Texts,
  {
    names,
    showName: show,
    when,
    link,
  }: { names: string[]; showName: string; when: When; link: string }
): string {
  return names.length === 1
    ? t.copied.answer.one({ given: givenName(names[0]), show, when, link })
    : t.copied.answer.several({ names, show, when, link })
}

/** More names than this in one message help nobody. */
const NAMES_IN_REMINDER = 12

export function buildAvailabilityReminder(
  t: Texts,
  {
    names,
    shows,
    week,
    link,
  }: {
    /** null: everybody in the show. */
    names: string[] | null
    shows: string[]
    /** Monday and Sunday, when it is about one week. */
    week?: { first: Day; last: Day }
    link: string
  }
): string {
  if (!names || names.length > NAMES_IN_REMINDER)
    return t.copied.freeTime.everyone({ shows, week, link })
  return names.length === 1
    ? t.copied.freeTime.one({ given: givenName(names[0]), shows, week, link })
    : t.copied.freeTime.several({ names, shows, week, link })
}

export function buildPartsReminder(
  t: Texts,
  { names, link }: { names: string[]; link: string }
): string {
  return names.length === 1
    ? t.copied.parts.one({ given: givenName(names[0]), link })
    : t.copied.parts.several({ names, link })
}

export interface CastOf {
  name: string
  songs: {
    title: string
    /** What this person plays in it. */
    parts: string[]
    tone: string | null
    toneChange: string | null
  }[]
}

/** "C → D". null without one. */
const keysOf = (song: { tone: string | null; toneChange: string | null }) =>
  [song.tone, song.toneChange].filter(Boolean).join(" → ") || null

/** Who is on which songs, or only what is new: one person by name, several with a line for each. */
export function buildCastMessage(
  t: Texts,
  {
    people,
    showName: show,
    link,
  }: { people: CastOf[]; showName: string; link: string }
): string {
  const cast = people.map(({ name, songs }) => ({
    name,
    places: songs.map((song) => ({
      parts: song.parts,
      title: song.title,
      key: keysOf(song),
    })),
  }))
  if (cast.length > 1)
    return t.copied.cast.several({ show, people: cast, link })
  const [{ name, places }] = cast
  return t.copied.cast.one({ given: givenName(name), show, places, link })
}

/** For one person: everything they still owe an answer to. */
export function buildPersonReminder(
  t: Texts,
  input: {
    name: string
    showName: string
    /** The rehearsals they have not answered for. */
    rehearsals: When[]
    /** They have marked no free time. */
    freeTime: boolean
    link: string
  }
): string {
  const { name, showName: show, rehearsals, freeTime, link } = input
  if (rehearsals.length === 0)
    return buildAvailabilityReminder(t, { names: [name], shows: [show], link })
  const given = givenName(name)
  return t.copied.answer.all({ given, show, rehearsals, freeTime, link })
}

/** For everybody who has not answered yet, one line for each rehearsal. */
export function buildAnswersReminder(
  t: Texts,
  input: {
    showName: string
    rehearsals: { when: When; names: string[] }[]
    link: string
  }
): string {
  const { showName, rehearsals, link } = input
  return rehearsals.length === 1
    ? buildAnswerReminder(t, { ...rehearsals[0], showName, link })
    : t.copied.answer.rehearsals({ show: showName, rehearsals, link })
}

/** For people who were just added to a show. */
export function buildWelcome(
  t: Texts,
  {
    names,
    showName: show,
    day,
    link,
  }: {
    names: string[]
    showName: string
    /** When the show is. */
    day: Day
    link: string
  }
): string {
  return names.length === 1
    ? t.copied.welcome.one({ given: givenName(names[0]), show, day, link })
    : t.copied.welcome.several({ names, show, day, link })
}

/** The club's invite link, to somebody who should come into a show. */
export function buildInvite(
  t: Texts,
  {
    newcomer,
    clubName: club,
    showName: show,
    link,
  }: {
    /** Empty while nobody has said a name. */
    newcomer: string
    clubName: string
    showName: string
    link: string
  }
): string {
  return newcomer
    ? t.copied.invite.one({ given: givenName(newcomer), club, show, link })
    : t.copied.invite.anyone({ club, show, link })
}

/** From somebody who runs a show to the club admins, who have the invite link. */
export function buildInviteRequest(
  t: Texts,
  input: {
    /** The club admins it goes to. */
    admins: string[]
    /** Who should come in. Empty while nobody has said a name. */
    newcomer: string
    showName: string
  }
): string {
  const { admins, showName: show } = input
  const newcomer = input.newcomer || null
  return admins.length === 1
    ? t.copied.askForLink.one({ given: givenName(admins[0]), newcomer, show })
    : t.copied.askForLink.several({ names: admins, newcomer, show })
}

/** To the whole group, when pictures are new. `album`: null for several of them. */
export const buildPicturesMessage = (
  t: Texts,
  input: {
    showName: string
    album: { name: string | null; pictures: number | null } | null
    link: string
  }
): string =>
  t.copied.pictures({
    show: input.showName,
    album: input.album?.name ?? null,
    pictures: input.album?.pictures ?? null,
    link: input.link,
  })

/** A show, for the messages about what to bring to it. */
export interface GearMessageShow {
  showName: string
  day: Day
  /** When it begins: "19:30" */
  time: string
  venue: string
  /** When everything has to be there. */
  by: CopiedGearTime | null
  link: string
}

/** Who brings what, to the whole group. Who can't is not named: the thing counts as one that nobody brings. */
export function buildGearMessage(
  t: Texts,
  { showName: show, ...about }: GearMessageShow,
  things: {
    name: string
    note: string
    atVenue: boolean
    isOpen: boolean
    isHere: boolean
    people: { name: string; answer: GearAnswer | null }[]
  }[],
  /** On the day nobody is asked for an answer any more. What nobody brings is still missing. */
  { onDay }: { onDay: boolean }
): string {
  const people = new Map<string, string[]>()
  for (const thing of things)
    for (const { name, answer } of thing.people)
      if (answer !== "no")
        people.set(name, [...(people.get(name) ?? []), withNoteBehind(thing)])
  const open = things.filter((thing) => thing.isOpen).map(withNoteBehind)
  const waits = things.some(
    (thing) => !thing.isHere && thing.people.some((p) => p.answer === null)
  )
  return t.copied.gear.list({
    show,
    ...about,
    people: [...people].map(([name, things]) => ({ name, things })),
    atVenue: things.filter((thing) => thing.atVenue).map(withNoteBehind),
    open,
    ask: open.length > 0 ? "take" : waits && !onDay ? "answer" : null,
  })
}

/** For people who have not said whether they can bring their things. `things`: only for one person, where they are known. */
export function buildGearReminder(
  t: Texts,
  {
    showName: show,
    names,
    things,
    ...about
  }: Pick<GearMessageShow, "showName" | "day" | "link"> & {
    names: string[]
    things?: { venue: string; by: CopiedGearTime | null; names: string[] }
  }
): string {
  const { day, link } = about
  return names.length === 1 && things
    ? t.copied.gear.one({
        given: givenName(names[0]),
        show,
        day,
        link,
        venue: things.venue,
        by: things.by,
        things: things.names,
      })
    : t.copied.gear.several({ names, show, day, link })
}
/** To the whole group: sort the pictures of a show together. Once somebody has begun it says how many are left. */
export const buildSortRequest = (
  t: Texts,
  {
    showName,
    sort: { pictures, seen, forClub },
    link,
  }: {
    showName: string
    sort: Pick<PictureSortDto, "pictures" | "seen" | "forClub">
    link: string
  }
): string =>
  t.copied.sortHelp({
    show: showName,
    pictures: pictures || null,
    left: seen > 0 ? pictures - seen : null,
    forClub,
    link,
  })

/** To the whole group, once all of them are sorted. */
export const buildSortDone = (
  t: Texts,
  input: { showName: string; chosen: number; link: string }
): string => t.copied.sortDone({ show: input.showName, ...input })

/** To whoever edits the pictures. */
export const buildEditorMessage = (
  t: Texts,
  input: { showName: string; chosen: number; best: number; link: string }
): string => t.copied.sortEditor({ show: input.showName, ...input })

/** From somebody who may not remove a picture themselves. */
export const buildRemovalRequest = (
  t: Texts,
  input: { showName: string; link: string }
): string => t.copied.sortRemoval({ show: input.showName, ...input })

export const buildBackstageMessage = (
  t: Texts,
  input: { showName: string; pictures: number; link: string }
): string =>
  t.copied.backstage({
    show: input.showName,
    pictures: input.pictures,
    link: input.link,
  })

/** To the whole group, without names. */
export const buildFreeTimeReminder = (t: Texts, link: string): string =>
  t.copied.freeTime.everyone({ link })

export interface SetlistInput {
  showName: string
  day: Day
  /** When it begins: "19:00" */
  time: string
  venue: string
  sections: {
    name: string
    songs: {
      title: string
      artist: string
      tone: string | null
      toneChange: string | null
      tempo: number | null
      meter: Meter | null
      parts: { name: string; people: string[] }[]
    }[]
  }[]
}

export function buildSetlistText(t: Texts, input: SetlistInput): string {
  const { showName: show, day, time, venue } = input
  const lines = [t.copied.setlist.heading({ show, day, time, venue })]
  let n = 0
  for (const section of input.sections) {
    lines.push("", section.name)
    for (const song of section.songs) {
      n += 1
      const title = song.artist ? `${song.title} (${song.artist})` : song.title
      const key = keysOf(song)
      const facts = [title, key && t.copied.setlist.key(key), tempoText(song)]
      lines.push(`${n}. ${facts.filter(Boolean).join(", ")}`)
      const performers = song.parts
        .filter((p) => p.people.length > 0)
        .map((p) => `${p.name}: ${p.people.join(", ")}`)
      if (performers.length > 0) lines.push(`   ${performers.join("; ")}`)
    }
  }
  return lines.join("\n")
}
