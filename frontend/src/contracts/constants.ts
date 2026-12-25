/**
 * Lists and limits shared by the backend and the frontend. No imports, no zod: safe for any page to load.
 * Canonical copy: <repo>/contracts/constants.ts, synced by scripts/sync-contracts.sh.
 */

export const ROLES = ["admin", "member"] as const
export type Role = (typeof ROLES)[number]

/**
 * The first parts of a club, in the language it is started in. Admins edit the list in Club settings. The same place in
 * both lists is the same part: that is how a club gets the names of the other language later (logic.ts, partNames).
 */
export const DEFAULT_PARTS = {
  vi: [
    "Hát chính",
    "Hát bè",
    "Rap",
    "Guitar acoustic",
    "Guitar điện",
    "Bass",
    "Keyboard",
    "Trống",
    "Cajon",
    "Violin",
  ],
  en: [
    "Vocals",
    "Backing vocals",
    "Rap",
    "Acoustic guitar",
    "Electric guitar",
    "Bass",
    "Keyboard",
    "Drums",
    "Cajon",
    "Violin",
  ],
} as const

/** Names that some of them had before. Clubs from that time still have them, and they are the same parts. */
export const FORMER_PART_NAMES: Readonly<Record<string, string>> = {
  Vocals: "Vocal",
  "Backing vocals": "Backing vocal",
}

/**
 * Stored in the place of a name, once the person has left the club or their account is gone (WriterDto, ClubEventDto).
 * It is no text for the page: that says it in the language of the reader.
 */
export const FORMER_MEMBER = "A former member"

/**
 * Covers: every show and song has a printed cover in two or three flat inks, after the hand-drawn covers of
 * Vietnamese song sheets (tờ nhạc). Only these names are stored; the frontend draws them.
 * Order matters for inks: a new show takes the least used one.
 */
export const INKS = ["lacquer", "turmeric", "jade", "indigo", "rose", "leaf", "plum", "slate"] as const
export type Ink = (typeof INKS)[number]
export const MOTIFS = [
  "moon",
  "waves",
  "rays",
  "rain",
  "record",
  "strings",
  "birds",
  "hills",
  "lotus",
  "window",
  "boat",
  "lamp",
] as const
export type Motif = (typeof MOTIFS)[number]
export interface Cover {
  ink: Ink
  motif: Motif
}

/** How well a person knows a song they are on. Self-reported, visible to the show. */
export const READINESS = ["learning", "nearly", "ready"] as const
export type Readiness = (typeof READINESS)[number]

/** Answers to "can you come to this rehearsal?". */
export const REHEARSAL_REPLIES = ["yes", "late", "no"] as const
export type RehearsalReply = (typeof REHEARSAL_REPLIES)[number]

/**
 * Where the choice of a time stands. "open": everybody needed is asked. "asked": only for a rehearsal that is set, somebody needed
 * has suggested another time. "kept": it ended with the time that was set.
 */
export const POLL_STATES = ["open", "asked", "kept"] as const
export type PollState = (typeof POLL_STATES)[number]
/** Days people have to answer, when the times are not nearer (logic.answerDay). */
export const POLL_ANSWER_DAYS = 2

/** Answers to "can you bring this?". */
export const GEAR_ANSWERS = ["yes", "no"] as const
export type GearAnswer = (typeof GEAR_ANSWERS)[number]

/** Time signatures a song can have. In 6/8 and 12/8 the beat people count is a dotted quarter note. */
export const METERS = ["4/4", "3/4", "2/4", "6/8", "12/8"] as const
export type Meter = (typeof METERS)[number]

export const LIMITS = {
  nameMax: 80,
  titleMax: 120,
  partNameMax: 40,
  partsPerSong: 12,
  membersPerPart: 10,
  clubParts: 40,
  capabilities: 20,
  notesMax: 1000,
  descriptionMax: 500,
  venueMax: 120,
  locationMax: 80,
  urlMax: 500,
  toneMax: 12,
  /** Beats per minute, whole numbers: what a metronome offers. */
  tempoMin: 30,
  tempoMax: 260,
  cuesPerSong: 24,
  cueLabelMax: 24,
  songMaxSeconds: 3600,
  replyNoteMax: 140,
  gearNameMax: 60,
  gearNoteMax: 140,
  peoplePerThing: 5,
  searchMin: 2,
  searchMax: 80,
  songsPerRehearsal: 30,
  /** In `add` and in `remove`. Every other hour of the four weeks on the board is 224. */
  freeTimeRangesPerChange: 250,
  emailsPerRequest: 200,
  rangeMaxDays: 62,
  rehearsalMaxHours: 12,
  /* Times to choose from for one rehearsal. Only those still ahead count. */
  /** From whoever runs it. */
  timesPerPoll: 6,
  /** From all members together, and from one of them. */
  suggestionsPerPoll: 4,
  suggestionsPerMember: 2,
  slotMaxHours: 16,
  inviteTtlDays: 14,
  /** Waiting invitations by email that one person sees at a time, so that many clubs cannot bury somebody in them. */
  invitationsAtOnce: 10,
  /** Invitations without an answer that somebody who is not a club admin can have in a club. For more there is the link. */
  openInvitesPerCoordinator: 30,
  /** New requests to join are refused beyond this many waiting in one club, and in all clubs for one person. */
  joinRequestsWaiting: 200,
  joinRequestsPerPerson: 5,
  /** Days a request is kept: without an answer, and after a "no". Until it is deleted the person cannot ask again. */
  joinRequestDays: 30,
  declinedRequestDays: 14,
  emailMax: 254,

  /* How much one club can hold. Far above real use: they stop a script from filling the server. */
  membersPerClub: 500,
  showsPerClub: 100,
  songsPerShow: 150,
  /** Things on the list of what to bring, those from the setlist included. */
  gearPerShow: 60,
  sectionsPerShow: 20,
  rehearsalsPerShow: 100,
  /** Rehearsals without a time yet. */
  pollsPerShow: 20,
  albumsPerShow: 30,
  /** Single pictures in one album, and links in one paste. */
  picturesPerAlbum: 500,
  /** Files of one Drive folder that the tab lists. The rest is one press away, in Google Drive. Sorting looks at more: SORT. */
  filesPerFolder: 1000,
  /** Single pictures that admins took off one show. */
  hiddenPicturesPerShow: 1000,
  /** Blocks of free time that are not over yet. */
  slotsPerPerson: 300,
} as const

/** Lists that come out of sorting the pictures of a show together. The picture dock can show one of them. */
export const SORT_LISTS = ["chosen", "best", "skipped"] as const
export type SortList = (typeof SORT_LISTS)[number]

/** What somebody says about one picture. */
export const SORT_CHOICES = ["skip", "choose", "best"] as const
export type SortChoice = (typeof SORT_CHOICES)[number]
/** "failed": it did not load, so there is nothing to say yet. */
export const SORT_ANSWERS = [...SORT_CHOICES, "failed"] as const
export type SortAnswer = (typeof SORT_ANSWERS)[number]

/** Sorting the pictures of a show together. */
export const SORT = {
  /** Pictures that one person gets at a time: about two minutes. */
  perPerson: 40,
  /** Of these, how many can be marked as the best ones. */
  best: 2,
  /** In one show. Videos, copies and RAW files beside their JPG do not count. */
  pictures: 10_000,
  /** The button stands on an album from here on. Below, the menu has it. */
  from: 100,
  hintMax: 90,
  /** Originals for one press. */
  originals: 20,
  /** From so many best ones on, admins read that the editor can start. */
  forEditor: 60,
} as const

/* Club admins: overview, charts, history */

/** What the history of a club remembers, by the group it is filtered with. Order = order in the filter. */
export const CLUB_EVENT_GROUPS = {
  people: [
    "member-joined",
    "members-added",
    /** Addresses that had not joined yet. */
    "invitations-taken-back",
    "requests-declined",
    "member-left",
    "member-removed",
    "admin-added",
    "admin-removed",
  ],
  shows: [
    "show-created",
    "show-changed",
    "show-deleted",
    "show-admin-added",
    "show-admin-removed",
    "pictures-added",
    "pictures-removed",
    /** Also when the whole club is asked later. */
    "sort-started",
    /** With everything that was chosen. */
    "sort-removed",
  ],
  club: [
    "club-started",
    "club-renamed",
    "parts-changed",
    /** The first parts got the names of the other language, everywhere in the club. */
    "parts-in-vietnamese",
    "parts-in-english",
    "invite-on",
    "invite-reset",
    "invite-off",
    /** The link for asking to join. */
    "ask-link-on",
    "ask-link-reset",
    "ask-link-off",
    /** The switch "Coordinators can invite people". */
    "show-admins-invite-on",
    "show-admins-invite-off",
    /** The switch "Everybody in a show can add backstage pictures". */
    "members-pictures-on",
    "members-pictures-off",
    "ai-on",
    "ai-off",
  ],
} as const
export type ClubEventGroup = keyof typeof CLUB_EVENT_GROUPS
export type ClubEventKind = (typeof CLUB_EVENT_GROUPS)[ClubEventGroup][number]

export const HISTORY = {
  /** A school year. Older entries are deleted. */
  days: 365,
  perPage: 30,
} as const

/**
 * A club that somebody started in the app is deleted when only they are in it, it has no show, and they have not
 * signed in for this many days.
 */
export const UNUSED_CLUB_DAYS = 60

/** How long after a rehearsal the notes on its answers are kept. They can be about somebody's health. The answers stay. */
export const REPLY_NOTE_DAYS = 30

/** "weeks" = the last 8 weeks, one bin each; "months" = the last 12 months. */
export const STATS_RANGES = ["weeks", "months"] as const
export type StatsRange = (typeof STATS_RANGES)[number]
export const STATS_BINS = { weeks: 8, months: 12 } as const satisfies Record<StatsRange, number>

/** Hours that the board asks for and the chart always shows. Marked hours outside of them are shown as well. */
export const FREE_HOURS = { from: 7, to: 22 } as const
/** Overview and charts look this far ahead for free time. */
export const FREE_DAYS_AHEAD = 14

/** Product timezone fallback; the real value comes from Workspace.timezone. */
export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh"

/** Which tab sent a request. Goes to the server only: nobody else gets it (WireEvent.yours). */
export const CLIENT_ID_HEADER = "x-client-id"

/* Live updates: GET /events */

/** The last event of a stream whose time is over. Nothing is wrong: open the next one at once. */
export const EVENTS_BYE = "bye"
/**
 * On every answer: the id of the last change when the server began with it. What it says is at least as new. So a page knows
 * whether it missed anything before its stream began.
 */
export const LAST_EVENT_HEADER = "x-last-event"
/** How often a page asks GET /events/last while no stream gets through. */
export const EVENTS_ASK_MS = 30_000

/**
 * A host that sends the page and passes /api on adds this header with a secret, so that the server knows that a request came
 * through it (ORIGIN_SECRET). It replaces whatever a visitor sends under this name.
 */
export const ORIGIN_SECRET_HEADER = "x-origin-secret"

/* Lossify AI */

/** Raise when the consent text (frontend/src/texts/<language>/ai/consent.ts) changes in either language: everyone is asked again. */
export const AI_CONSENT_VERSION = 2

export const AI_LIMITS = {
  messageMax: 1000,
  /** Model steps in one run (a step = one request that may call tools). */
  steps: 6,
  runSeconds: 90,
  proposalMinutes: 15,
  /** Chats and undecided proposals are deleted after this long. */
  chatDays: 30,
  /** Audit rows hold no message text. */
  auditDays: 180,
  /** A conversation starts over after this many messages from the person. */
  turnsPerConversation: 20,
} as const

/** Backstage pictures: taken in the app, for the people of the show. */
export const BACKSTAGE = {
  /** What one person adds in 24 hours, in all shows together. What they took back counts. */
  perDay: 30,
  /** Pictures of others that somebody who runs nothing can delete in 24 hours. */
  deletedPerDay: 30,
  perShow: 1000,
  keptPerShow: 200,
  /** Pictures can be added until this many days after the show. */
  addDays: 14,
  /** Nobody sees them any more, this many days after the show. */
  daysAfter: 30,
  /** Those that an admin keeps. */
  keptDaysAfter: 730,
  /** A show can have a date years ahead. No picture that nobody keeps is shown longer than this. */
  mostDays: 400,
  noteMax: 90,
  /** Of the picture, and of the small one for lists. The page makes them smaller until they fit. */
  pictureBytes: 500_000,
  smallBytes: 60_000,
  /** Pixels. A panorama has a short side below 1080. */
  shortSide: 1080,
  longSide: 2400,
  smallShortSide: 360,
  smallLongSide: 800,
  /** Of one club. */
  clubBytes: 1_000_000_000,
} as const
