import type { When } from "@/texts/day"
import { send, when } from "@/texts/en/words"
import { unbroken } from "@/texts/say"

interface Writer {
  /** null: they have left the club. */
  name: string | null
}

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
    pictures: send("a message about the pictures"),
    /** Who brings what to a show. */
    gear: send("the list"),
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
    notFound: "This page doesn't exist",
    notFoundWhy: "Check the address, or go to Home.",
    /** `what`: "the setlist" */
    notLoaded: ({ what }: { what: string }) =>
      `Couldn't load ${what}. Check your connection and try again.`,
    offline: "You're offline. You can keep reading; saving needs a connection.",
    backOnline: "Back online.",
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
