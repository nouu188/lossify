import type { Day, When } from "@/texts/day"
import {
  atStart,
  count,
  day,
  first,
  minutes,
  send,
  when,
} from "@/texts/en/words"
import { unbroken } from "@/texts/say"
import type { Who } from "@/texts/values"

interface Writer {
  /** null: they have left the club. */
  name: string | null
}

/** A rehearsal without a time is called by its songs. `song`: the first one, null when it has none left. */
export interface PollName {
  song: string | null
  songs: number
  fullCast: boolean
}
const bySongs = ({ song, songs }: PollName) =>
  songs > 1 ? `“${song}” and ${count(songs - 1, "more song")}` : `“${song}”`

/** "You, An and 3 more". The reader first, as nobody looks for themselves behind the names. */
const canCome = ({ names, you }: Who) =>
  atStart(first(you ? ["you", ...names] : names, 3))

/** What components/, hooks/ and app/ say, and the words for states that stand on many pages. */
export const shared = {
  /** What can be copied or shared (CopyButton). One text for each device: a phone shares, a computer copies. */
  send: {
    reminder: send("a reminder"),
    /** For more than one rehearsal. `all`: for every one that waits for answers. */
    reminderFor: ({ rehearsals, all }: { rehearsals: number; all: boolean }) =>
      send(
        `a reminder for ${!all ? rehearsals : rehearsals === 2 ? "both" : `all ${rehearsals}`} rehearsals`
      ),
    message: send("a message"),
    messageFor: ({ name }: { name: string }) => send(`a message for ${name}`),
    /** One text for several people. */
    messageForAll: (people: number) =>
      send(`one message for ${people === 2 ? "both" : `all ${people}`}`),
    /** Everything that one person sings and plays. */
    songs: send("their parts"),
    welcome: send("a welcome message"),
    invite: send("the invite link"),
    /** Asks a club admin for the invite link. */
    request: send("a request"),
    /** The four messages about a rehearsal. */
    planned: send("the details"),
    newTime: send("the new time"),
    newPlace: send("the new place"),
    cancellation: send("a cancellation message"),
    /** While the time of a rehearsal is being chosen, and once it is set or stays. */
    times: send("the times"),
    setTime: send("the rehearsal time"),
    keptTime: send("a message that it stays"),
    pictures: send("a message about the pictures"),
    /** Who brings what to a show. */
    gear: send("the list"),
    /** Asks everybody to sort the pictures of a show. */
    sorting: send("a request for help"),
    sorted: send("a message that it's done"),
    editor: send("a message for the editor"),
  },
  copy: "Copy",
  copied: "Copied",
  copiedToSend: "Copied. Paste it into a message to send it.",
  cannotCopy: "Couldn't copy. Select the text and copy it yourself.",

  /** What someone said about a rehearsal. */
  answers: {
    yes: "Coming",
    late: "Late",
    no: "Can't come",
    none: "No answer",
    /** The same once the rehearsal is over, and nobody waits for it any more. */
    silent: "No answer",
    /**
     * Under a name: someone else added the answer. `time`: when they will be there, if it was said. `by`: null
     * when it was the reader.
     */
    told: ({ time, by }: { time: string; by: string | null }) =>
      time
        ? `Arriving ${time}, added by ${by ?? "you"}`
        : `Added by ${by ?? "you"}`,
    /**
     * "6 coming, 1 late, 2 no answer". How many gave each answer; `none`: how many gave none. `isOver`: the rehearsal
     * is, so that no more answers will come.
     */
    counts: ({
      yes,
      late,
      no,
      none,
      isOver = false,
    }: Record<"yes" | "late" | "no" | "none", number> & {
      isOver?: boolean
    }) => {
      const needed = yes + late + no + none
      if (needed === 0) return isOver ? "Nobody needed" : "Nobody needed yet"
      if (needed === 1) {
        if (yes) return "Coming"
        if (late) return "Late"
        if (no) return "Can't come"
        return isOver ? "No answer" : "No answer yet"
      }
      if (none === needed)
        return `${needed} people, ${isOver ? "nobody answered" : "no answers yet"}`
      if (yes === needed)
        return `${needed === 2 ? "Both" : `All ${needed}`} are coming`
      return (
        [
          [yes, "coming"] as const,
          [late, "late"] as const,
          [no, "can't come"] as const,
          [none, "no answer"] as const,
        ]
          .filter(([n]) => n > 0)
          // Lines break only behind a comma.
          .map(([n, said]) => unbroken(`${n} ${said}`))
          .join(", ")
      )
    },
  },
  /** The reader's own answer, under every rehearsal they are needed at. */
  reply: {
    question: "Will you be there?",
    said: {
      yes: "You're coming",
      late: "You'll be late",
      no: "You can't come",
    },
    /** A show admin wrote the answer down. */
    writtenBy: {
      yes: ({ name }: Writer) =>
        `${name ?? "A former member"} added your answer: Coming`,
      late: ({ name }: Writer) =>
        `${name ?? "A former member"} added your answer: Late`,
      no: ({ name }: Writer) =>
        `${name ?? "A former member"} added your answer: Can't come`,
    },
    addNote: "Add a note",
    editNote: "Edit note",
    note: "Your note",
    /** Under the field, because a reason can be private. */
    whoReads: "Show admins and club admins can read your note.",
    noteWhenLate: "What time will you be there?",
    noteOptional: "Add a note (optional)",
    send: "Send",
    failed: "Couldn't save your answer.",
    /** Said where the answer goes away once it is given. */
    saved: "Your answer is saved",
    savedMore: "You can change it under Rehearsals in the show.",
  },
  /** The reader's own answer about something they are down to bring to a show. "Couldn't save" is in `reply`. */
  gear: {
    /** Names the two buttons. */
    question: ({ thing }: { thing: string }) => `Can you bring ${thing}?`,
    answers: { yes: "I can bring it", no: "I can't" },
    said: { yes: "You're bringing it", no: "You can't bring it" },
    /** A show admin wrote the answer down. */
    writtenBy: {
      yes: ({ name }: Writer) =>
        `${name ?? "A former member"} added your answer: You can bring it`,
      no: ({ name }: Writer) =>
        `${name ?? "A former member"} added your answer: You can't bring it`,
    },
  },
  rehearsal: {
    now: "Now",
    startsIn: (minutes: number) => `Starts in ${minutes} min`,
    /** For three days after a rehearsal was moved. Says only what is different. */
    moved: ({ when: w }: { when: When }) => `Moved. It was ${when(w)}.`,
    movedAway: ({ when: w, place }: { when: When; place: string }) =>
      `Moved. It was ${when(w)}, ${place}.`,
    newPlace: ({ place }: { place: string }) => `New place. It was ${place}.`,
    /** For three days after its time was chosen together. */
    timeSet: "Time set.",
  },
  /**
   * Choosing the time of a rehearsal together. Until it is set people say what is possible: "can come", never "coming".
   */
  poll: {
    title: "Choosing a time",
    name: (r: PollName) => {
      if (r.fullCast) return "Everyone in the show"
      return r.song === null ? "Rehearsal" : bySongs(r)
    },
    /** The same inside a sentence: "Set the time for …". */
    nameInside: (r: PollName) => {
      if (r.fullCast) return "everyone's rehearsal"
      return r.song === null ? "this rehearsal" : bySongs(r)
    },
    about: ({ minutes: n, place }: { minutes: number; place: string }) =>
      `${minutes(n)}${place ? `, ${place}.` : ". No place yet."}`,
    /** `day`: null when it is today. */
    answerBy: ({ day: d }: { day: Day | null }) =>
      `Answer by ${d ? day(d) : "today"}`,
    question: "When can you come?",
    /** Whoever had said that they can come is asked again. */
    longer: ({ before, now }: { before: number; now: number }) =>
      `The rehearsal is longer now, ${minutes(now)} instead of ${minutes(before)}, so you're asked again.`,
    whoSees: "The others can see your answers.",
    answers: { yes: "Can come", late: "Late", no: "Can't come" },
    /** The reader's own answer, once every time has one. */
    said: {
      yes: "You can come.",
      late: "You'd be late.",
      no: "You can't come.",
    },
    /** A show admin wrote the reader's answer down. */
    addedBy: ({ name }: Writer) =>
      `Your answer was added by ${name ?? "a former member"}.`,
    /** Names only for who can come. `late`, `no`: how many. */
    whoCan: ({ yes, late, no }: { yes: Who; late: number; no: number }) =>
      [
        (yes.you || yes.names.length > 0) && `${canCome(yes)} can come`,
        late > 0 && unbroken(`${late} late`),
        no > 0 && unbroken(`${no} can't come`),
      ]
        .filter(Boolean)
        .join(", "),
    everyone: "Everyone can come",
    nobodyMissing: "Nobody is missing",
    noAnswers: "No answers yet",
    /** For whoever runs it. The same as `shared.answers.counts`, about what is possible. */
    counts: ({
      yes,
      late,
      no,
      none,
    }: Record<"yes" | "late" | "no" | "none", number>) => {
      const needed = yes + late + no + none
      if (needed === 0) return "Nobody needed yet"
      if (needed > 1 && none === needed)
        return `${needed} people, no answers yet`
      if (needed > 1 && yes === needed)
        return `${needed === 2 ? "Both" : `All ${needed}`} can come`
      return [
        [yes, "can come"] as const,
        [late, "late"] as const,
        [no, "can't come"] as const,
        [none, "no answer"] as const,
      ]
        .filter(([n]) => n > 0)
        .map(([n, said]) => unbroken(`${n} ${said}`))
        .join(", ")
    },
    /** `name`: null when it was the reader. */
    suggestedBy: ({ name }: { name: string | null }) =>
      `Suggested by ${name ?? "you"}.`,

    /** "Can come" to every time that lies in the reader's free time. */
    useFreeTime: "Use my free time",
    /** In the place of that button once it was pressed. */
    usedFreeTime: (times: number) => `${count(times, "time")} answered`,
    /** What is left after that. `times`: how many. */
    restNo: (times: number): string =>
      `The other ${times === 1 ? "time" : "times"}: Can't come`,
    /** In the place of that one. */
    allAnswered: "All times answered",
    change: "Change answers",

    suggest: "Suggest another time",
    takeBack: "Take it back",
    notTakenBack: "Couldn't take this time off.",
    form: {
      free: "When you're free",
      other: "Another time",
      date: "Date",
      start: "Start",
      /** The rehearsal ends when it does; nobody chooses that here. `isSet`: it has a time already. */
      length: ({ minutes: n, isSet }: { minutes: number; isSet: boolean }) =>
        `${minutes(n)}, ${isSet ? "as it is now" : "like the other times"}.`,
      send: "Suggest this time",
      failed: "Couldn't save this time.",
      added: "Your time was added",
      /** For a rehearsal that is set. */
      forAdmins:
        "Your suggested time is saved. Show admins will see it on Home.",
    },
    /** The reader's own, for a rehearsal that is set. */
    mine: ({ when: w }: { when: When }) => `You suggested ${when(w)}.`,
    mineKept: ({ when: w }: { when: When }) =>
      `You suggested ${when(w)}. The time stays as it is.`,

    /** A rehearsal that has a time gets another one. */
    present: ({ when: w }: { when: When }) =>
      `Now: ${when(w)}. The old time stands until a new one is set.`,
    presentShort: "A new time is being chosen.",

    set: "Set this time",
    notSet: "Couldn't set the time.",
    /** Somebody has changed the songs, the length or the times meanwhile. */
    hasChanged:
      "The rehearsal has just changed. Look at it again, then set the time.",
    /** Nobody has said yet where it is. */
    place: {
      question: "Where is it?",
      place: "Place",
      recent: "Recent places",
      action: "Set the time",
    },
    /** Right after pressing. `place` may be empty. */
    isSet: ({ when: w, place }: { when: When; place: string }) =>
      `Set: ${when(w)}${place && `, ${place}`}`,
    changedSince: "Couldn't undo. The rehearsal has changed since.",
    /** Somebody has planned the same one for the time from before. */
    oldTimeTaken: "Couldn't undo. Another rehearsal is at the old time now.",
    /** The undone time is a question again. */
    unset: "The time is being chosen again",
  },

  /** How well someone knows a song. */
  readiness: {
    question: ({ song }: { song: string }) =>
      `How ready are you for “${song}”?`,
    learning: "Learning",
    nearly: "Nearly there",
    ready: "Ready",
    none: "No answer yet",
  },
  /** Why someone is not marked as free. Stands under their name. */
  freeTime: {
    "other-times": "Marked other times",
    "not-that-week": "Hasn't marked that week",
    nothing: "Hasn't marked free time",
  },
  /** Read out: the place of the small messages at the edge of the page. */
  messages: "Notifications",
  /** On each of them. */
  closeMessage: "Close",
  noParts: "Your club hasn't set up its list of parts yet.",

  /** Stands for a name in a list or a row. */
  someoneWhoLeft: "Former member",
  /** Stands for the title of a song that was deleted. */
  removedSong: "Deleted song",
  /** The same inside a sentence: "written by a former member". */
  formerMember: "a former member",

  cover: {
    colour: "Colour",
    drawing: "Drawing",
    random: "Random cover",
    inks: {
      lacquer: "Lacquer red",
      turmeric: "Turmeric yellow",
      jade: "Jade green",
      indigo: "Indigo blue",
      rose: "Rose pink",
      leaf: "Leaf green",
      plum: "Plum purple",
      slate: "Night blue",
    },
    motifs: {
      moon: "Moon over water",
      waves: "Waves",
      rays: "Microphone",
      rain: "Umbrella in the rain",
      record: "Record",
      strings: "Guitar strings",
      birds: "Birds on wires",
      hills: "Hills",
      lotus: "Lotus",
      window: "Window",
      boat: "Boat",
      lamp: "Street lamp",
    },
  },
  /** The name of the player from YouTube and the others. */
  recordingOn: ({ song, provider }: { song: string; provider: string }) =>
    `${song} on ${provider}`,
  theme: {
    label: "Light or dark",
    light: "Light",
    dark: "Dark",
    system: "Same as device",
  },
  chart: {
    asTable: "Show as table",
    asChart: "Show as chart",
    fewer: "Show fewer",
    /** One bar, read out with the numbers of its parts: "This week so far, 1 rehearsal: 5 coming, 2 late". */
    withNumbers: ({
      name,
      parts,
    }: {
      name: string
      parts: { value: number; label: string }[]
    }) =>
      `${name}: ${parts.map(({ value, label }) => `${value} ${label}`).join(", ")}`,
  },
  timeZone: {
    /** Where the usual name of the city is not the one in "Asia/Ho_Chi_Minh". */
    cities: { hcm: "Ho Chi Minh City" },
    /** `time`: its English name, "Vietnam time". `offset`: "GMT+7". */
    detail: ({ time, offset }: { time: string; offset: string }) =>
      `${time}, ${offset}`,
  },

  /** A page or a part of it that cannot be shown. */
  state: {
    forbidden: "You can't open this",
    forbiddenWhy: "You don't have access to this.",
    /** In the Club area, for a show admin. */
    clubAdminsOnly: "Only club admins can open this",
    clubAdminsOnlyWhy: "As a show admin, you can open the other tabs.",
    openOverview: "Open the overview",
    gone: "This show isn't available",
    goneWhy: "It may have been deleted, or you may have been removed from it.",
    backToShows: "Back to shows",
    unavailable: "Couldn't reach Lossify",
    unavailableWhy: "Check your connection and try again in a few minutes.",
    /** Something answers in place of the server. */
    serverFault:
      "The Lossify server has a fault. It isn't your connection. Try again in a few minutes. If it happens again, tell the person who runs the server.",
    notFound: "This page doesn't exist",
    notFoundWhy: "Check the address, or go to Home.",
    /** `what`: "the setlist" */
    notLoaded: ({ what }: { what: string }) =>
      `Couldn't load ${what}. Check your connection and try again.`,
    offline: "You're offline. You can keep reading; saving needs a connection.",
    backOnline: "Back online.",
    /** The server sleeps when nobody uses Lossify. `starting`: nothing is on the page yet. */
    starting:
      "Lossify is starting after a quiet spell. This usually takes about a minute, and the page opens by itself.",
    /** The page is there, and what somebody changes goes out later by itself. */
    startingHere:
      "Lossify is starting after a quiet spell. This usually takes about a minute. You can keep reading; changes are saved after that.",
    startingLong: "Lossify hasn't started yet. The page keeps trying.",
    /** While a change waits for that, also in front of a sheet. */
    changeWaits:
      "Lossify is starting. Your change will be saved in about a minute.",
    signOutFailed:
      "Couldn't sign you out. Check your connection and try again.",
  },
  /** Someone else saved the same thing while the reader was changing it. */
  conflict: {
    /**
     * `who`: undefined when the server did not say. `what`: "the time and the place", undefined for all of it.
     * `ago`: "2 min ago", null for a moment ago, undefined when nobody knows.
     */
    text: ({
      who = "Someone",
      what = "this",
      ago,
    }: {
      who?: string
      what?: string
      ago?: string | null
    }) => {
      const change = () => {
        if (ago === null) return `has just changed ${what}`
        return ago
          ? `changed ${what} ${ago}`
          : `has changed ${what} since you opened it`
      }
      return `${who} ${change()}. Your changes are still here.`
    },
    useTheirs: ({ name }: { name: string }) => `Use ${name}'s version`,
    useOther: "Use the other version",
    keepMine: "Keep my changes",
  },
}
