import { SORT } from "@/contracts/constants"
import type { Day, When } from "@/texts/day"
import {
  all,
  count,
  day,
  either,
  minutes,
  number,
  span,
  when,
} from "@/texts/en/words"
import { lines } from "@/texts/say"

export interface CopiedRehearsal {
  show: string
  when: When
  place: string
  /** What the show admin wrote about it: "Run-through". Empty: nothing. */
  note: string
  /** null: everyone in the show is needed. `given`: when it is one person only, the name to speak to them. */
  called: { songs: string[]; names: string[]; given: string | null } | null
  link: string
}

/** A rehearsal without a time. `name`: from `shared.poll.name`. */
export interface CopiedPoll extends Omit<CopiedRehearsal, "when"> {
  name: string
  times: When[]
  /** null: no day was named. */
  answerBy: Day | null
  /** How many minutes it takes now, when it has got longer and people have to answer again. */
  longer?: number
}

/**
 * How a message about a set time ends. Somebody may have said long ago that they can come: `waiting` are the names of
 * those who have not, "nobody" when not one has answered, null when all have.
 */
export interface Closing {
  waiting?: string[] | "nobody" | null
  link: string
}

/** What someone does in a song. `key`: "C → D", or null without one. */
export interface CopiedPlace {
  parts: string[]
  title: string
  key: string | null
}

const key = (key: string) => `key ${key}`
const places = (songs: CopiedPlace[]) =>
  all(
    songs.map(
      (song) =>
        `${all(song.parts)} in “${song.title}”${song.key ? ` (${key(song.key)})` : ""}`
    )
  )
/** More than two are too many in the middle of a question. */
const forShows = (shows: string[]) =>
  shows.length > 2 ? "our next shows" : all(shows)
/** When and where everything has to be. `day`: null when it is the day of the show. `venue` may be empty. */
export interface CopiedGearTime {
  time: string
  day: Day | null
}
/** "at Hội trường A by 16:00", "there by 18:00 on Tue 12 Jan" */
const gearBy = (venue: string, by: CopiedGearTime) =>
  `${venue ? `at ${venue}` : "there"} by ${by.time}${by.day ? ` on ${day(by.day)}` : ""}`
/** Monday and Sunday */
type Week = { first: Day; last: Day }
const onWeek = (week?: Week) =>
  week ? ` on ${span(week.first, week.last)}` : ""
const rehearsalOf = ({ show, name }: { show: string; name: string | null }) =>
  `${show} rehearsal${name ? `, ${name}` : ""}`
const closing = ({ waiting, link }: Closing, question: string) =>
  waiting === "nobody" || waiting === undefined
    ? `${question} Answer here: ${link}`
    : waiting && `Still waiting for ${all(waiting)}. Answer here: ${link}`
/** What stands under the time and the place of a rehearsal. */
const program = ({ called, note }: Pick<CopiedRehearsal, "called" | "note">) =>
  lines(
    note,
    called &&
      `${called.songs.length === 1 ? "Song" : "Songs in order"}: ${called.songs.join(", ")}`,
    called
      ? called.names.length > 0 && `Who's needed: ${called.names.join(", ")}`
      : "Who's needed: everyone in the show"
  )

/**
 * Messages that a member copies and sends into the club's group chat under their own name (lib/chat-messages.ts).
 * `given`: the given name, for one person. `names`: the full names of several, as given names repeat.
 */
export const copied = {
  rehearsal: (r: CopiedRehearsal) =>
    lines(
      `Rehearsal: ${r.show}`,
      `${when(r.when)}, ${r.place}`,
      program(r),
      `Can you come? Answer here: ${r.link}`
    ),
  /** `before`: what it was. `newTime`, `newPlace`: what is different, one of them or both. */
  rehearsalMoved: (
    r: CopiedRehearsal & {
      before: { when: When; place: string }
      newTime: boolean
      newPlace: boolean
      /** Those who have not answered, when others have already: the new time was chosen together. */
      waiting?: Closing["waiting"]
    }
  ) =>
    r.newTime
      ? lines(
          `Rehearsal moved: ${r.show}`,
          `New: ${when(r.when)}, ${r.place}`,
          r.newPlace
            ? `Old: ${when(r.before.when)}, ${r.before.place}`
            : `Old: ${when(r.before.when)}`,
          program(r),
          closing(r, "Can you still come?")
        )
      : lines(
          `New place for the rehearsal: ${r.show}`,
          when(r.when),
          `New place: ${r.place}`,
          `Old place: ${r.before.place}`,
          program(r),
          `Can you still come? Answer here: ${r.link}`
        ),
  rehearsalCancelled: (r: CopiedRehearsal) =>
    lines(
      `Rehearsal cancelled: ${r.show}`,
      `${when(r.when)}, ${r.place}`,
      `No need to come: ${(r.called && r.called.names.join(", ")) || "everyone"}`
    ),

  /** Choosing the time of a rehearsal together. */
  poll: {
    chooseTime: (p: CopiedPoll) =>
      lines(
        `Choose a rehearsal time: ${p.show}`,
        ...p.times.map(when),
        p.place && `Place: ${p.place}`,
        program(p),
        p.answerBy && `Answer by ${day(p.answerBy)}`,
        p.longer
          ? `The rehearsal is ${minutes(p.longer)} now. When can you come? Answer again here: ${p.link}`
          : `When can you come? Answer here: ${p.link}`
      ),
    /** For one that is set. `now`: when it is. */
    chooseAgain: (p: CopiedPoll & { now: When }) =>
      lines(
        `Choose a new rehearsal time: ${p.show}`,
        `Now: ${when(p.now)}`,
        "Other times:",
        ...p.times.map(when),
        p.answerBy && `Answer by ${day(p.answerBy)}`,
        "The old time stands until a new one is set.",
        `When can you come? Answer here: ${p.link}`
      ),
    /** `name`: null when it is for everyone in the show. */
    remindOne: (m: {
      given: string
      show: string
      name: string | null
      link: string
    }) =>
      `Hi ${m.given}. We're choosing a time for the ${rehearsalOf(m)}. When can you come? Answer here: ${m.link}`,
    remindSeveral: (m: {
      names: string[]
      show: string
      name: string | null
      link: string
    }) =>
      `Hi everyone. We're choosing a time for the ${rehearsalOf(m)}. Still waiting for ${all(m.names)}. Answer here: ${m.link}`,
    /** From whoever has just suggested one. */
    timeAdded: (m: {
      show: string
      name: string | null
      when: When
      link: string
    }) =>
      `One more time for the ${rehearsalOf(m)}: ${when(m.when)}. Can you come? Answer here: ${m.link}`,
    timeSet: (r: CopiedRehearsal & Pick<Closing, "waiting">) =>
      lines(
        `Rehearsal time set: ${r.show}`,
        `${when(r.when)}, ${r.place}`,
        program(r),
        closing(r, "Can you come?")
      ),
    /** After it was chosen again. */
    timeKept: (r: Pick<CopiedRehearsal, "show" | "when" | "place">) =>
      lines(`Rehearsal time stays: ${r.show}`, `${when(r.when)}, ${r.place}`),
    cancelled: (p: Pick<CopiedPoll, "show" | "name" | "called">) =>
      lines(
        `Rehearsal cancelled: ${p.show}`,
        p.name,
        `No need to come: ${(p.called && p.called.names.join(", ")) || "everyone"}`
      ),
  },

  answer: {
    one: (m: { given: string; show: string; when: When; link: string }) =>
      `Hi ${m.given}. There's a ${m.show} rehearsal on ${when(m.when)}. Can you come? Answer here: ${m.link}`,
    several: (m: { names: string[]; show: string; when: When; link: string }) =>
      `Hi everyone. There's a ${m.show} rehearsal on ${when(m.when)}. Can you come? Still waiting for ${all(m.names)}. Answer here: ${m.link}`,
    /** More than one rehearsal, each with those who have not answered for it. */
    rehearsals: (m: {
      show: string
      rehearsals: { when: When; names: string[] }[]
      link: string
    }) =>
      lines(
        `Hi everyone. Can you come to the ${m.show} rehearsals? Still waiting for:`,
        ...m.rehearsals.map((r) => `${when(r.when)}: ${r.names.join(", ")}`),
        `Answer here: ${m.link}`
      ),
    /** Everything that one person still owes an answer to: one or more rehearsals, perhaps their free time too. */
    all: (m: {
      given: string
      show: string
      rehearsals: When[]
      freeTime: boolean
      link: string
    }) =>
      [
        m.rehearsals.length === 1
          ? `Hi ${m.given}. There's a ${m.show} rehearsal on ${when(m.rehearsals[0])}. Can you come?`
          : `Hi ${m.given}. Can you come to the ${m.show} rehearsals on ${all(m.rehearsals.map(when))}?`,
        ...(m.freeTime ? ["Please also mark when you're free."] : []),
        `Answer here: ${m.link}`,
      ].join(" "),
  },

  freeTime: {
    /** `week`: Monday and Sunday, when it is about one week. */
    one: (m: { given: string; shows: string[]; week?: Week; link: string }) =>
      `Hi ${m.given}. Can you mark when you're free${onWeek(m.week)}, so we can plan rehearsals for ${forShows(m.shows)}? Mark it here: ${m.link}`,
    several: (m: {
      names: string[]
      shows: string[]
      week?: Week
      link: string
    }) =>
      `Hi everyone. Can you mark when you're free${onWeek(m.week)}, so we can plan rehearsals for ${forShows(m.shows)}? Still waiting for ${all(m.names)}. Mark it here: ${m.link}`,
    /** To the whole group, without names. No `week`: the next two. */
    everyone: (m: { shows?: string[]; week?: Week; link: string }) =>
      `Hi everyone. Can you mark when you're free${onWeek(m.week) || " in the next two weeks"}, so we can plan rehearsals${m.shows ? ` for ${forShows(m.shows)}` : ""}? Mark it here: ${m.link}`,
  },

  parts: {
    one: (m: { given: string; link: string }) =>
      `Hi ${m.given}. What do you sing or play? Add it here, so we know who can do each part: ${m.link}`,
    several: (m: { names: string[]; link: string }) =>
      `Hi everyone. What do you sing or play? Still waiting for ${all(m.names)}. Add it here, so we know who can do each part: ${m.link}`,
  },

  /** Who plays what, or only what is new. */
  cast: {
    one: (m: {
      given: string
      show: string
      places: CopiedPlace[]
      link: string
    }) =>
      `Hi ${m.given}. Your parts in ${m.show}: ${places(m.places)}. Songs and recordings: ${m.link}`,
    several: (m: {
      show: string
      people: { name: string; places: CopiedPlace[] }[]
      link: string
    }) =>
      lines(
        `Hi everyone. New parts in ${m.show}:`,
        ...m.people.map((p) => `${p.name}: ${places(p.places)}`),
        `Songs and recordings: ${m.link}`
      ),
  },

  /** For people who were just added to a show. */
  welcome: {
    one: (m: { given: string; show: string; day: Day; link: string }) =>
      `Hi ${m.given}. You're now in ${m.show}, which is on ${day(m.day)}. Tell us what you sing or play and when you're free: ${m.link}`,
    several: (m: { names: string[]; show: string; day: Day; link: string }) =>
      `Hi ${all(m.names)}. You're now in ${m.show}, which is on ${day(m.day)}. Tell us what you sing or play and when you're free: ${m.link}`,
  },

  /** The club's invite link, to someone who should come into a show. */
  invite: {
    one: (m: { given: string; club: string; show: string; link: string }) =>
      `Hi ${m.given}. Join ${m.club} here, then we can add you to ${m.show}: ${m.link}`,
    /** Without a name yet. */
    anyone: (m: { club: string; show: string; link: string }) =>
      `Join ${m.club} here, then we can add you to ${m.show}: ${m.link}`,
  },

  /** For a public post, to people nobody knows. The link stands in a line of its own, which nobody edits. */
  recruit: {
    text: (m: { club: string }) =>
      lines(
        `${m.club} is looking for new members.`,
        "If you sing or play an instrument, ask to join. Sign in with Google, no need to comment."
      ),
    link: (m: { link: string }) => `Ask to join here: ${m.link}`,
  },
  /** After requests were accepted, under the same post: Lossify tells nobody. */
  result: (m: { club: string; link: string }) =>
    `If you asked to join ${m.club}, open this link again in Chrome or Safari to see the answer: ${m.link}`,

  /** From a show admin to the club admins, who have the invite link. */
  askForLink: {
    /** `newcomer`: null while there is no name. */
    one: (m: { given: string; newcomer: string | null; show: string }) =>
      m.newcomer
        ? `Hi ${m.given}. Could you send ${m.newcomer} the club's invite link? They're joining ${m.show}.`
        : `Hi ${m.given}. Could you send me the club's invite link? Someone new is joining ${m.show}.`,
    several: (m: { names: string[]; newcomer: string | null; show: string }) =>
      m.newcomer
        ? `Could ${either(m.names)} send ${m.newcomer} the club's invite link? They're joining ${m.show}.`
        : `Could ${either(m.names)} send me the club's invite link? Someone new is joining ${m.show}.`,
  },

  /**
   * New pictures of a show. `album`: its name, null without one or for several albums; the line then goes.
   * `pictures`: null where nobody here knows how many are in the folder.
   */
  pictures: (m: {
    show: string
    album: string | null
    pictures: number | null
    link: string
  }) =>
    lines(
      `New pictures: ${m.show}`,
      m.album &&
        [m.album, m.pictures && count(m.pictures, "picture")]
          .filter(Boolean)
          .join(", "),
      `See them here: ${m.link}`
    ),

  /** Who brings what to a show. */
  gear: {
    /**
     * The whole list. `things`: "Keyboard (with the stand and pedal)". `ask`: what the last line asks for: who takes what
     * is `open`, an answer of those who were chosen, or nothing any more.
     */
    list: (m: {
      show: string
      day: Day
      /** When it begins. */
      time: string
      venue: string
      by: CopiedGearTime | null
      people: { name: string; things: string[] }[]
      atVenue: string[]
      open: string[]
      ask: "take" | "answer" | null
      link: string
    }) =>
      lines(
        `Gear for ${m.show}`,
        !m.by
          ? [day(m.day), m.time, m.venue].filter(Boolean).join(", ")
          : m.by.day
            ? `The show is on ${day(m.day)}. Bring everything ${m.venue ? `to ${m.venue} ` : ""}by ${m.by.time} on ${day(m.by.day)}.`
            : `${day(m.day)}, ${gearBy(m.venue, m.by)}`,
        ...m.people.map((p) => `${p.name}: ${p.things.join(", ")}`),
        m.atVenue.length > 0 && `Already at the venue: ${m.atVenue.join(", ")}`,
        m.ask === "take"
          ? `Nobody is bringing ${either(m.open)} yet. Please say here if you can: ${m.link}`
          : m.ask === "answer"
            ? `Please check your things and answer here: ${m.link}`
            : `The list is here: ${m.link}`
      ),
    one: (m: {
      given: string
      show: string
      day: Day
      venue: string
      by: CopiedGearTime | null
      things: string[]
      link: string
    }) =>
      `Hi ${m.given}. ${m.show} is on ${day(m.day)}${m.by ? `, with everything ${gearBy(m.venue, m.by)}` : ""}. Can you bring ${all(m.things)}? Please answer here: ${m.link}`,
    /** Where only the names are known. */
    several: (m: { names: string[]; show: string; day: Day; link: string }) =>
      `${m.show} is on ${day(m.day)}. ${all(m.names)} ${m.names.length === 1 ? "hasn't" : "haven't"} said yet if they can bring their gear. Please answer here: ${m.link}`,
  },
  /**
   * Asks people to sort the pictures of a show. `pictures`: null while nobody knows how many there are. `left`: how many
   * nobody has seen, null at the start. `forClub`: everybody in the club may help, not only the people of the show.
   */
  sortHelp: (m: {
    show: string
    pictures: number | null
    left: number | null
    forClub: boolean
    link: string
  }) =>
    lines(
      `Sort the pictures together: ${m.show}`,
      m.left !== null
        ? `${count(m.left, "picture")} still to see`
        : m.pictures !== null &&
            `${count(m.pictures, "picture")}, about ${SORT.perPerson} each, 2 minutes`,
      `${m.forClub ? "Please" : "If you're in the show, please"} help here: ${m.link}`
    ),
  sortDone: (m: { show: string; chosen: number; link: string }) =>
    lines(
      `Pictures sorted: ${m.show}`,
      `${number(m.chosen)} chosen. Thank you, everyone.`,
      `See them here: ${m.link}`
    ),
  /** `best`: 0 when nobody has marked any. */
  sortEditor: (m: {
    show: string
    chosen: number
    best: number
    link: string
  }) =>
    lines(
      `Pictures to edit: ${m.show}`,
      m.best > 0
        ? `The best ${number(m.best)} of ${number(m.chosen)} chosen`
        : `${number(m.chosen)} chosen`,
      `Open this on a computer to get the originals: ${m.link}`
    ),
  /** Somebody asks the show admins to take one picture out of the show. */
  sortRemoval: (m: { show: string; link: string }) =>
    lines(`Please remove one picture: ${m.show}`, `Open it here: ${m.link}`),

  /** The pictures that the people of the show took themselves. */
  backstage: (m: { show: string; pictures: number; link: string }) =>
    lines(
      `Backstage: ${m.show}`,
      count(m.pictures, "picture"),
      `See them here: ${m.link}`
    ),

  /** The running order as text. Its lines are put together in lib/chat-messages.ts. */
  setlist: {
    /** `time`: "19:00". `venue`: may be empty. */
    heading: (s: { show: string; day: Day; time: string; venue: string }) =>
      [s.show, `${day(s.day)} ${s.day.year}`, s.time, s.venue]
        .filter(Boolean)
        .join(", "),
    /** `key`: "C → D" */
    key,
  },
}
