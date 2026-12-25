import type { Day } from "@/texts/day"
import { all, count, day, either, first, weekday } from "@/texts/en/words"
import { say, type Wrap } from "@/texts/say"

export type FreeHours = "all-day" | { from: string; to: string | null }

const persons = (n: number) => count(n, "person", "people")
/** One person by name, several as a number: "An", "3 people" */
const nameOrNumber = (names: string[]) =>
  names.length === 1 ? names[0] : persons(names.length)
const isOrAre = (names: string[]) => (names.length === 1 ? "is" : "are")
/** How many names stand in a sentence before "and 3 more". */
const NAMES = 3
/** Naming every part of a busy singer would fill the dialog. */
const NAMED_PARTS = 4

/** What is still open about someone (people-open.ts), after "Nobody here matches “bass” and". */
const isOpen = {
  answer: "hasn't answered",
  songs: "doesn't have a song yet",
  free: "hasn't marked free time",
  parts: "hasn't said what they sing or play",
}

/** The people of a show: the list, what is open about them, adding, removing, replacing and leaving. */
export const people = {
  /** In "Couldn't load …". */
  what: "the people in this show",
  /** For members. `ask`: who can change something, null once the show is over. Empty: only a club admin can. */
  hint: ({ ask }: { ask: string[] | null }) =>
    ask
      ? `Choose a name to see their songs. To change a part or a rehearsal, ask ${either(ask) || "a club admin"}.`
      : "Choose a name to see their songs.",
  emptyWhy: "People appear here once a show admin adds them.",
  /** For a show admin. */
  emptyHowTo: "Add everyone who sings or plays, then choose their songs.",
  /** `text`: what was searched for. `only`: the chip that is on, or null. */
  noMatch: ({
    text,
    only,
  }: {
    text: string
    only: keyof typeof isOpen | null
  }) =>
    only
      ? `Nobody here matches “${text}” and ${isOpen[only]}.`
      : `Nobody here matches “${text}”.`,
  /** Spoken while someone searches. */
  shown: ({ shown, people }: { shown: number; people: number }) =>
    `${shown} of ${persons(people)}`,
  copyNames: "Copy names",

  search: {
    /** The spoken name of the field. */
    label: "Search people by name or part",
    placeholder: "Search by name",
    byName: "By name",
    bySongs: "Most songs",
    /** The spoken name of the choice between the two. `chosen`: what it shows. */
    order: ({ chosen }: { chosen: string }) => `${chosen}, order of people`,
    /** In front of the parts, each with how many people can do it. */
    canPlay: "Can do",
  },

  /** Chips over the list, for show admins. Each shows only the people something is missing from. */
  chips: {
    label: "Show only people with",
    answer: "No answer",
    /** The rehearsal it is about. `isNear`: less than a week ahead, so the weekday is enough. */
    answerFor: ({ day: d, isNear }: { day: Day; isNear: boolean }) =>
      `No answer for ${isNear ? weekday(d) : day(d)}`,
    answerForSpoken: ({ day: d }: { day: Day }) => `No answer for ${day(d)}`,
    songs: "No songs",
    free: "Free time not marked",
    parts: "No parts chosen",
  },
  /** Next to the button that helps, while a chip is on. */
  open: {
    answer: (n: number) =>
      `${persons(n)} ${n === 1 ? "hasn't" : "haven't"} answered`,
    songs: (n: number) =>
      `${persons(n)} ${n === 1 ? "doesn't" : "don't"} have a song yet`,
    free: (n: number) =>
      `${persons(n)} ${n === 1 ? "hasn't" : "haven't"} marked free time`,
    parts: (n: number) =>
      `${persons(n)} ${n === 1 ? "hasn't" : "haven't"} said what they sing or play`,
  },
  /** The same once nobody is left. */
  done: {
    answer: "Everyone has answered.",
    songs: "Everyone has a song.",
    free: "Everyone's free time is marked.",
    parts: "Everyone has said what they sing or play.",
  },

  /** One person in the list. */
  row: {
    you: "you",
    admin: "Show admin",
    noParts: "No parts chosen yet",
    /** Somebody who cannot answer anything before they join. `parts`: what a club admin has chosen for them, if anything. */
    invited: ({ parts }: { parts: string[] }) =>
      ["Invited, not joined yet", parts.join(", ")].filter(Boolean).join(". "),
    songs: ({ songs }: { songs: number; isOver: boolean }) =>
      songs === 0 ? "No songs" : count(songs, "song"),
  },
  /**
   * The open row: how someone is doing, in one breath. null: not known, or not for the reader to see. `unanswered`,
   * `cannot`: rehearsals. `coming`: the same, 0 while one of the other two says more.
   */
  summary: ({
    isMe,
    songs,
    unanswered,
    cannot,
    coming,
    freeDays,
  }: {
    isMe: boolean
    songs: number | null
    unanswered: number
    cannot: number
    coming: number
    /** Of the next two weeks. */
    freeDays: number | null
  }) => {
    const rehearsals = (n: number) => count(n, "rehearsal")
    const not = isMe ? "You haven't" : "Hasn't"
    return [
      songs === 0 && `${isMe ? "You don't" : "Doesn't"} have a song yet.`,
      !!songs && `${isMe ? "You have" : "Has"} ${count(songs, "song")}.`,
      unanswered > 0 &&
        `${not} said if ${isMe ? "you're" : "they're"} coming to ${rehearsals(unanswered)}.`,
      cannot > 0 &&
        `${isMe ? "You can't" : "Can't"} come to ${rehearsals(cannot)}.`,
      coming > 0 &&
        `${isMe ? "You're coming" : "Coming"} to ${rehearsals(coming)}.`,
      freeDays === 0 && `${not} marked free time for the next two weeks.`,
      freeDays !== null &&
        freeDays > 0 &&
        `${isMe ? "You're free" : "Free"} on ${freeDays < 14 ? count(freeDays, "day") : "every day"} in the next two weeks.`,
    ]
      .filter(Boolean)
      .join(" ")
  },
  /** The same once the show is over. */
  past: ({ isMe, songs }: { isMe: boolean; songs: number }) =>
    songs === 0
      ? `${isMe ? "You had" : "Had"} no songs.`
      : `${isMe ? "You performed" : "Performed"} ${count(songs, "song")}.`,

  songs: {
    title: "Songs",
    what: "their songs",
    /** Songs that are not in the setlist yet. */
    ideas: "Ideas",
    /** The way to the songs without enough people. */
    needPeople: (songs: number) =>
      `${count(songs, "song needs", "songs need")} people`,
    /** The spoken name of the button "Change". */
    change: ({ song }: { song: string }) => `Change people for ${song}`,
  },
  /** Over the people who are new on a part, each with a message to take along. */
  tellThem: "Let them know",

  rehearsals: {
    what: "their rehearsals",
    none: "No rehearsals yet.",
    noAnswer: "No answer yet",
  },
  freeTime: {
    what: "free time",
    more: (days: number) => `and ${count(days, "more day")}`,
    /** Behind a day. `to`: null when it lasts until the evening. "18:00" */
    times: (times: FreeHours[]) =>
      times
        .map((time) => {
          if (time === "all-day") return "all day"
          return time.to ? `${time.from}–${time.to}` : `from ${time.from}`
        })
        .join(" and "),
  },

  /** What someone can sing and play, as a show admin sees it and fills it in for them. */
  parts: {
    can: (parts: string[]) => `Can do ${parts.join(", ")}`,
    /** Not by themselves. `by`: a name, or "a former member". */
    chosenBy: ({ by }: { by: string }) => `Chosen by ${by}`,
    choseThese: ({ name }: { name: string }) => `${name} chose these`,
    choose: "Choose their parts",
    change: "Change their parts",
    /** The reader's own, on the page Me. */
    changeMine: "Change my parts",
    question: ({ name }: { name: string }) => `What does ${name} sing or play?`,
    howTo: ({ name }: { name: string }) =>
      `Changes are saved as you make them. ${name} can see that you added this, and can change it.`,
    /** The spoken name of the list to choose from. */
    label: ({ name }: { name: string }) => `What ${name} sings or plays`,
    failed: ({ name }: { name: string }) => `Couldn't save ${name}'s parts.`,
    /** They were faster than the show admin. */
    justChosen: ({ name, parts }: { name: string; parts: string[] }) =>
      `${name} has just chosen these themselves: ${parts.join(", ")}.`,
    justCorrected: ({ by, parts }: { by: string; parts: string[] }) =>
      `Just corrected by ${by}: ${parts.join(", ")}.`,
  },

  /** Show admin or not. */
  role: {
    give: "Make show admin",
    take: "Remove show admin",
    given: ({ name }: { name: string }) => `${name} is now a show admin`,
    taken: ({ name }: { name: string }) =>
      `${name} isn't a show admin any more`,
    failed: ({ name }: { name: string }) => `Couldn't change ${name}'s role.`,
    /** Asked for the last one only. */
    question: ({ name }: { name: string }) => `Remove ${name} as show admin?`,
    questionWhy:
      "This show will have no show admin. Club admins can still change it.",
    keep: "Keep as show admin",
  },

  add: {
    howTo: ({ show }: { show: string }) => `Choose who to add to ${show}.`,
    search: "Search by name or part",
    picked: (n: number) =>
      n === 0 ? "Nobody chosen yet" : `${persons(n)} chosen`,
    pickAll: (n: number) => `Choose all ${n}`,
    unpickAll: "Clear these",
    /** The spoken name of the list of names that are chosen, and of one of them: pressing it takes it out. */
    pickedLabel: "Chosen",
    unpick: ({ name }: { name: string }) => `Remove ${name}`,
    /** How many of the chosen names do not fit. Behind the names, on a button. */
    more: (n: number) => `and ${n} more`,
    fewer: "Show fewer",
    submit: (n: number) => `Add ${persons(n)}`,

    what: "the club's members",
    /** The groups of the list. */
    groups: {
      removed: "Just removed",
      joinedToday: "Joined today",
      canPlay: (parts: string[]) =>
        `Can fill a missing part: ${parts.join(", ")}`,
      others: "Everyone else",
      club: "In the club",
    },
    invited: "Invited",
    /**
     * Under someone who was taken out a moment ago: what adding them brings back. `takenOver`: one of their parts
     * has someone else by now, who stays.
     */
    returns: ({ songs, takenOver }: { songs: number; takenOver: boolean }) => {
      if (songs === 0) return "Comes back as before"
      return `Comes back to ${count(songs, "song")}${takenOver ? ", alongside whoever took over" : ""}`
    },
    everyoneIsIn: "Everyone in the club is in this show",
    nobodyPlays: (parts: string[]) =>
      `Nobody else in the club can do ${either(parts)}.`,
    alreadyIn: (names: string[]) =>
      `${first(names, NAMES)} ${isOrAre(names)} already in this show.`,

    /** Chooses everyone from another show at once. Stands in front of the shows. */
    sameAs: "Same people as",
    samePicked: (n: number) => `${n} chosen`,
    sameAllIn: ({ show }: { show: string }) =>
      `Everyone from ${show} is already in this show.`,
    sameFailed: ({ show }: { show: string }) =>
      `Couldn't load the people in ${show}.`,

    done: ({ names, show }: { names: string[]; show: string }) =>
      `Added ${nameOrNumber(names)} to ${show}`,
    sayHello: "Lossify doesn't notify them, so send them a message.",
    /** They were taken out before, and that can no longer be undone. */
    withoutSongs: (names: string[]) =>
      `Added ${first(names, NAMES)} again, but without songs`,
    withoutSongsWhy: "Their songs can no longer be restored.",
    /** Undo did not take someone out again. */
    stillIn: ({ names, show }: { names: string[]; show: string }) =>
      `${nameOrNumber(names)} ${isOrAre(names)} still in ${show}`,
    stillInWhy: (_people: number) =>
      "They already have a part there, have answered about a rehearsal or something to bring, or have added a backstage picture.",
    undoFailed: ({ names, show }: { names: string[]; show: string }) =>
      `Couldn't undo. ${nameOrNumber(names)} ${isOrAre(names)} still in ${show}.`,
  },

  /** Someone who is not in the club cannot be in a show. */
  newcomer: {
    title: "Is someone missing?",
    /** `name`: what was searched for. */
    unknown: ({ name }: { name: string }) =>
      `There's nobody called “${name}” in the club yet.`,
    /** `ask`: club admins who can help. Empty: the reader can do it alone. */
    howTo: ({ hasLink, ask }: { hasLink: boolean; ask: string[] }) => {
      const link = "New people join with the club's invite link."
      if (hasLink)
        return ask.length > 0 ? `${link} ${either(ask)} can send it.` : link
      const none = `${link} There's no working link at the moment.`
      return ask.length > 0 ? `${none} ${either(ask)} can create one.` : none
    },
    turnOn: "Create an invite link",
    email: "Their email address",
    invited: ({ email }: { email: string }) => `Invited ${email}`,
    invitedWhy:
      "Lossify doesn't send emails. Ask them to sign in with this email address and choose “Join”.",
    alreadyInvited:
      "This email address has already been invited. Look under “Not joined yet”.",
    alreadyInClub:
      "Someone with this email address is already in the club. Look for their name.",
    failed: "Couldn't add them. Try again.",
  },

  /** Taking someone out of the show, and who takes over what they leave. */
  remove: {
    action: "Remove from show",
    pending: "Removing…",
    keep: "Keep in the show",
    question: ({ name, show }: { name: string; show: string }) =>
      `Remove ${name} from ${show}?`,
    questionWhy:
      "You can undo this. If you add them again within 15 minutes, their parts and answers are restored.",
    /** Over their places in songs: those nobody else is on, and the others. */
    leavesEmpty: "Will need someone",
    staysFilled: "Will still have someone",
    /** One of these places. `quiet` sets a word in grey. */
    place: ({
      part,
      song,
      quiet,
    }: {
      part: string
      song: string
      quiet: Wrap
    }) => say`${part} ${quiet("in")} ${song}`,
    /** Under a place. `staying`: who else is on it. `isIdea`: the song is not in the setlist. One of them is given. */
    placeWhy: ({ staying, isIdea }: { staying: string[]; isIdea: boolean }) =>
      [
        isIdea && "Song idea",
        staying.length > 0 &&
          `${first(staying, NAMES)} ${isOrAre(staying)} still on this part`,
      ]
        .filter(Boolean)
        .join(", "),
    /** `rehearsals`: still ahead. */
    rehearsals: ({ name, rehearsals }: { name: string; rehearsals: number }) =>
      `${name} is needed at ${count(rehearsals, "upcoming rehearsal")}.`,

    /** Two sentences in the title once it is done. The second counts down. */
    done: ({ name }: { name: string }) => `${name} was removed from the show.`,
    toFill: (places: number) =>
      places === 0
        ? "Every part has someone."
        : `${count(places, "part")} to fill.`,
    fillHowTo:
      "Choose who takes over. You can leave a part open and fill it later.",
    tellThem: "Lossify doesn't notify them, so send them a message.",

    /** The message with Undo. */
    removed: ({ name, show }: { name: string; show: string }) =>
      `Removed ${name} from ${show}`,
    failed: ({ name }: { name: string }) =>
      `Couldn't remove ${name} from the show. Try again.`,
    /** Before anything was asked. */
    stillIn: ({ name }: { name: string }) =>
      `Couldn't remove ${name} from the show.`,
    alreadyGone: ({ name }: { name: string }) =>
      `${name} was already removed from the show.`,

    undoing: "Undoing…",
    back: ({ name, show }: { name: string; show: string }) =>
      `${name} is back in ${show}`,
    /** Not everything came back. */
    partlyBack: ({ name }: { name: string }) => `${name} is back in the show`,
    /** `songs`: whose parts have changed. `rehearsals`: moved. One of them may be 0. */
    partlyBackWhy: ({
      name,
      songs,
      rehearsals,
    }: {
      name: string
      songs: number
      rehearsals: number
    }) => {
      const have = (n: number) => (n === 1 ? "has" : "have")
      return [
        songs > 0 &&
          `${count(songs, "song")} ${have(songs)} changed since, so check who plays.`,
        rehearsals > 0 &&
          `${count(rehearsals, "rehearsal")} ${have(rehearsals)} moved since, so ${name} needs to answer again.`,
      ]
        .filter(Boolean)
        .join(" ")
    },
    undoTooLate:
      "This can no longer be undone. You can still add them again with “Add people”.",
    undoFailed: ({ name }: { name: string }) =>
      `Couldn't bring ${name} back. Try again.`,
  },

  leave: {
    /** In the open row of the reader. */
    open: "Leave this show",
    question: "Leave this show?",
    action: "Leave show",
    checking: "Checking…",
    checkingWhy: "Checking which songs you have…",
    cannotCheck: "Couldn't check which songs you have. You can still leave.",
    /** What the reader gives up. `rehearsals`: still ahead. */
    why: ({
      parts,
      rehearsals,
    }: {
      parts: { part: string; song: string }[]
      rehearsals: number
    }) => {
      const booked = count(rehearsals, "upcoming rehearsal")
      if (parts.length === 0)
        return rehearsals > 0
          ? `You'll be removed from ${booked}.`
          : "You have no songs or upcoming rehearsals."
      const named = parts
        .slice(0, NAMED_PARTS)
        .map(({ part, song }) => `${part} in “${song}”`)
      if (parts.length > NAMED_PARTS)
        named.push(`${parts.length - NAMED_PARTS} more`)
      const taken = `Someone else will have to take over ${all(named)}.`
      return rehearsals > 0
        ? `${taken} You'll also be removed from ${booked}.`
        : taken
    },
    /** Backstage pictures of the reader that others can see. */
    pictures: (n: number): string =>
      n === 1
        ? "The backstage picture you took stays. Delete it before you go if you don't want to leave it behind."
        : "The backstage pictures you took stay. Before you go, delete any you don't want to leave behind.",
    left: ({ show }: { show: string }) => `You left ${show}`,
    failed: "Couldn't leave the show. Try again.",
  },
}
