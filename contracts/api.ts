/**
 * Lossify shared API contract (v1).
 *
 * CANONICAL COPY: <repo>/contracts/api.ts
 * Synced verbatim (scripts/sync-contracts.sh) to:
 *   backend/src/contracts/api.ts
 *   frontend/src/contracts/api.ts
 * Never edit the copies. Edit the canonical file, run the sync script, commit all three.
 *
 * Rules for this file:
 * - Values without zod live in constants.ts, so a page can use them without loading zod.
 * - Depends only on `zod` (v4). No Node, React, Nest or Prisma imports.
 * - No TS `enum`, no namespaces, no parameter properties (frontend uses erasableSyntaxOnly).
 * - Type-only exports use `export type` / `export interface` (frontend uses verbatimModuleSyntax).
 * - Every timestamp on the wire is an ISO-8601 instant string with offset, e.g. "2026-12-03T12:00:00.000Z".
 */
import { z } from "zod"
import { LANGUAGES, type Language } from "./language"
import { DRIVE_ID, isGooglePhotos, isPlainUrl, parseDriveLink, type DriveRef } from "./links"
import { cleanName, cleanText, normalizeText } from "./logic"
import { why, type Because, type FieldName } from "./problems"
import { ROLES, INKS, MOTIFS, METERS, READINESS, REHEARSAL_REPLIES, GEAR_ANSWERS, LIMITS, CLUB_EVENT_GROUPS, STATS_RANGES } from "./constants"
import type { Role, Cover, Meter, Readiness, RehearsalReply, GearAnswer, ClubEventGroup, ClubEventKind, StatsRange } from "./constants"

/* ------------------------------------------------------------------------- */
/* Constants (enums live in code, stored as TEXT in the database)             */
/* ------------------------------------------------------------------------- */

export * from "./constants"

export const coverSchema: z.ZodType<Cover, Cover> = z.object({ ink: z.enum(INKS), motif: z.enum(MOTIFS) })

/* ------------------------------------------------------------------------- */
/* Reusable field schemas                                                     */
/* ------------------------------------------------------------------------- */

export const idSchema = z.uuid({ error: "Invalid id" })
export const isoInstant = z.iso.datetime({ offset: true, error: "Use an ISO date-time with offset" })
/** Names and other short facts. */
const optionalLine = (max: number, field: FieldName) =>
  z
    .string()
    .overwrite(cleanName)
    .max(max, { error: why("field/too-long", { field, max }) })
const requiredLine = (max: number, field: FieldName) => optionalLine(max, field).min(1, { error: why("field/missing", { field }) })
/** May have several lines. */
const optionalText = (max: number, field: FieldName) =>
  z
    .string()
    .overwrite(cleanText)
    .max(max, { error: why("field/too-long", { field, max }) })
const httpUrl = z
  .string()
  .trim()
  .max(LIMITS.urlMax, { error: why("link/too-long", { max: LIMITS.urlMax }) })
  .regex(/^https?:\/\/\S+$/i, { error: why("link/no-http") })
  .refine(isPlainUrl, { error: why("link/hidden") })
/** Optional URL: empty string or null become null. */
const nullableUrl = z
  .union([httpUrl, z.literal(""), z.null()])
  .transform((v) => (v === "" || v === null ? null : v))
const nullableShort = (max: number, field: FieldName) =>
  z
    .union([optionalLine(max, field), z.null()])
    .transform((v) => (v === null || v === "" ? null : v))
const nullableSeconds = z.number().int().min(1).max(LIMITS.songMaxSeconds).nullable()
const emailAddress = (error: string) =>
  z
    .email({ error })
    .max(LIMITS.emailMax, { error })
    .transform((e) => e.toLowerCase())
const partName = requiredLine(LIMITS.partNameMax, "part-name")
const version = z.number().int().min(1)
/** What the server stores for good (the first parts, the first section) is in the language on the screen. Omitted: that of the account. */
const onScreen = z.enum(LANGUAGES).optional()

const uniqueCaseInsensitive = (list: string[]) =>
  new Set(list.map((s) => s.trim().toLocaleLowerCase())).size === list.length

/* ------------------------------------------------------------------------- */
/* Auth                                                                       */
/* ------------------------------------------------------------------------- */

export const googleLoginSchema = z.object({ credential: z.string().min(10).max(4096) })
export type GoogleLoginInput = z.infer<typeof googleLoginSchema>

export const devLoginSchema = z.object({
  email: emailAddress(why("email/missing")),
  code: z.string().min(1, { error: why("dev-code/missing") }).max(100),
})
export type DevLoginInput = z.infer<typeof devLoginSchema>

export interface AuthConfigDto {
  /** null when Google sign-in is not configured (local dev). */
  googleClientId: string | null
  /** true only when NODE_ENV !== "production" and DEV_LOGIN_ENABLED=true. */
  devLogin: boolean
  /** People without a club may start one on this server. Asked before anybody signs in for nothing. */
  clubSignUp: boolean
  /** Whom to ask about personal data on this server (PRIVACY_CONTACT). null: nobody is named, so a club admin. */
  privacyContact: string | null
}

export interface UserDto {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  /** What they chose. null: nothing yet, so Vietnamese. */
  language: Language | null
}

/** PATCH /me */
export const updateMeSchema = z.object({ language: z.enum(LANGUAGES) })
export type UpdateMeInput = z.infer<typeof updateMeSchema>

export interface MembershipDto {
  memberId: string
  workspaceId: string
  workspaceName: string
  timezone: string
  role: Role
  capabilities: string[]
  /** The club's part vocabulary (Workspace.parts). */
  parts: string[]
  /** Who filled in `capabilities` for this person. null = they did it themselves, or nobody has. Their own save clears it. */
  partsBy: WriterDto | null
  /** Admin of at least one show (or of the club): sees the Club area for the shows they run. */
  managesShows: boolean
  /**
   * May read the member list (GET /workspaces/:id/members): club admins, and whoever runs a show that is not over
   * (logic.isOverForAdmins).
   */
  seesMembers: boolean
  /**
   * May read the invite link (WorkspaceDto.invite) and add people by email: club admins, and while
   * WorkspaceDto.showAdminsInvite is on whoever runs a show that is not over. Only club admins turn the link on or off
   * or renew it.
   */
  canInvite: boolean
}

/** A club added this person's address and waits for their answer. Until they join, the club knows only the address. */
export interface InvitationDto {
  id: string
  workspaceName: string
  /** null when whoever invited them has left the club, or when the club was made with `yarn club:create`. */
  invitedByName: string | null
}

/** Your own request to a club that has not answered it yet. */
export interface WaitingRequestDto {
  id: string
  workspaceId: string
  workspaceName: string
}

export interface MeDto {
  user: UserDto
  /**
   * Empty array = signed in but not in any club → frontend shows /no-club. The last one is the club to open where none is
   * remembered: the one joined last among those where the person is in a show that is not over, else among all.
   */
  memberships: MembershipDto[]
  /**
   * To the address they sign in with now, newest first, at most LIMITS.invitationsAtOnce: after an answer the next ones
   * follow. POST /me/invitations/:id/accept answers with the MembershipDto, DELETE /me/invitations/:id says no.
   */
  invitations: InvitationDto[]
  /** Clubs they asked to join that have not answered, newest first. DELETE /me/join-requests/:id withdraws one. */
  joinRequests: WaitingRequestDto[]
  /** This person may start a club now: they are in none, and this server takes new clubs. */
  canStartClub: boolean
}

/* ------------------------------------------------------------------------- */
/* Workspace (club), invite link, link for asking to join, members            */
/* ------------------------------------------------------------------------- */

export interface InviteDto {
  code: string
  expiresAt: string
  expired: boolean
}

/** The link for public posts: whoever opens it can only ask to join. It has no end date, and "on" brings the same code back. */
export interface AskLinkDto {
  code: string
  open: boolean
}

export interface WorkspaceDto {
  id: string
  name: string
  timezone: string
  parts: string[]
  /** Up to 10 most recent distinct rehearsal locations in this club (for one-tap reuse). */
  recentLocations: string[]
  /** The current link, for people with MembershipDto.canInvite. null while there is none, and for everyone else. */
  invite: InviteDto | null
  /** null while nobody has turned it on yet, and for everybody but club admins, whatever `showAdminsInvite` says. */
  ask: AskLinkDto | null
  /** Switch "Coordinators can invite people". Off in a new club. Everybody in the club may read it, club admins change it. */
  showAdminsInvite: boolean
}

export const updateWorkspaceSchema = z
  .object({
    name: requiredLine(LIMITS.nameMax, "club-name").optional(),
    parts: z
      .array(partName)
      .min(1, { error: why("part/none") })
      .max(LIMITS.clubParts)
      .refine(uniqueCaseInsensitive, { error: why("part/twice") })
      .optional(),
    /** Lossify AI for the whole club. Each person still has to agree for themselves. */
    aiEnabled: z.boolean().optional(),
    /** Admins of shows may read the invite link and add people by email. */
    showAdminsInvite: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { error: "Nothing to update" })
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>

/** GET /workspaces/:id/parts/names?language= : what the POST of the same address would rename. */
export const partNamesQuerySchema = z.object({ language: z.enum(LANGUAGES) })
export type PartNamesQuery = z.infer<typeof partNamesQuerySchema>
export interface PartNameDto {
  from: string
  to: string
  /** Somebody uses the new name already. The two become one, and Undo cannot tell them apart again. */
  joins: boolean
}

/**
 * POST /workspaces/:id/parts/names. The first parts of a club get the names of this language wherever the club has stored
 * the others: its list, what people can play, every song. `only`: just these, which is how it is undone. `to` has to be a
 * name of the same part; anything else is ignored.
 */
export const namePartsSchema = z.object({
  language: z.enum(LANGUAGES),
  only: z.array(z.object({ from: partName, to: partName })).max(LIMITS.clubParts).optional(),
})
export type NamePartsInput = z.infer<typeof namePartsSchema>
export interface NamedPartsDto {
  /**
   * The way back for every name that nobody used before: with this as `only`, the same call in the other language takes
   * everything back.
   */
  undoable: { from: string; to: string }[]
  /** False: there was nothing to rename. */
  changed: boolean
}

/** The runtime knows more zone names than any list it gives out ("Asia/Ho_Chi_Minh"), so ask it. */
function isTimeZone(name: string): boolean {
  if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)+$|^UTC$/.test(name)) return false
  try {
    new Intl.DateTimeFormat("en", { timeZone: name })
    return true
  } catch {
    return false
  }
}

/** POST /workspaces: somebody without a club starts one and is its first admin. Answers with their MembershipDto. */
export const createWorkspaceSchema = z.object({
  name: requiredLine(LIMITS.nameMax, "club-name"),
  timezone: z.string().max(64).refine(isTimeZone, { error: why("time-zone/unknown") }),
  language: onScreen,
})
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>

/** GET /join/:code, for the code of an invite link and for that of a link for asking to join (AskLinkDto). */
export interface JoinPreviewDto {
  workspaceId: string
  workspaceName: string
  /** Who turned the invite link on. null when they have left, while coordinators pass it on too, and for the other link. */
  invitedByName: string | null
  /** Always false for the link for asking to join. */
  expired: boolean
  /** Only meaningful when the caller has a session; false otherwise. */
  alreadyMember: boolean
  /** Set: with this link the reader can only ask to join. null: POST /join/:code lets them in, or they are in already. */
  ask: {
    /** false: the club takes no new requests. */
    open: boolean
    /** What the club can choose from. Empty while the reader is signed out. */
    parts: string[]
    /** What the reader has asked. null also when the club said no and they can ask again. */
    request: MyJoinRequestDto | null
  } | null
}

export interface MyJoinRequestDto {
  id: string
  createdAt: string
  /** null: it waits for the club. Else the club said no, and from this moment on the person can ask again. */
  askAgainAt: string | null
}

/**
 * POST /join/:code/request. Answers with the JoinPreviewDto as it is afterwards, also when nothing was written because the
 * link is off, the club has said no a moment ago or the person is in already. A second time replaces what the first one said.
 */
export const askToJoinSchema = z.object({
  /** Only names from the club's list are kept. */
  capabilities: z
    .array(partName)
    .max(LIMITS.capabilities)
    .refine(uniqueCaseInsensitive, { error: why("part/listed-twice") })
    .default([]),
  /** So that the club recognises them. */
  note: nullableShort(LIMITS.replyNoteMax, "note").default(null),
})
export type AskToJoinInput = z.infer<typeof askToJoinSchema>

/** GET /workspaces/:id/join-requests, for club admins: who waits for an answer, oldest first. */
export interface JoinRequestDto {
  id: string
  /** Name and picture come from their Google account: they prove an account, not a person. */
  name: string
  email: string
  avatarUrl: string | null
  capabilities: string[]
  note: string | null
  createdAt: string
  /**
   * Look twice. "removed": an admin once took them out of this club. "same-name": somebody in the club, or somebody else who
   * waits, has this name.
   */
  mark: "removed" | "same-name" | null
}

/**
 * POST /workspaces/:id/join-requests/answer, for club admins. "accept": they are members now, all of them or, when the club
 * has no room for all, nobody. "decline": they can ask again after LIMITS.declinedRequestDays. "wait" undoes "decline", also
 * when others have asked since, so more than LIMITS.joinRequestsWaiting can wait and want an answer.
 */
export const answerRequestsSchema = z.object({
  ids: z.array(idSchema).min(1, { error: why("person/none") }).max(LIMITS.membersPerClub),
  answer: z.enum(["accept", "decline", "wait"]),
})
export type AnswerRequestsInput = z.infer<typeof answerRequestsSchema>

export interface AnsweredRequestsDto {
  /** Whom the answer still concerned. Left out: who has withdrawn, and whom another admin has answered. */
  ids: string[]
  /** "accept": the new members, in the same order. */
  memberIds: string[]
}

export interface MemberDto {
  id: string
  /** User's Google name; while somebody is only invited: the email's local part. */
  name: string
  /** Only filled for club admins and on your own row; null for everyone else. */
  email: string | null
  avatarUrl: string | null
  role: Role
  capabilities: string[]
  /** "invited" = added by email and has not joined yet. Whether the address has an account is never told. */
  status: "invited" | "active"
  /** Who added the address, until the person joins. Only filled for club admins. Both are null also when they have left. */
  invitedById: string | null
  invitedByName: string | null
  joinedAt: string | null
}

/** GET /workspaces/:id/members. For people with MembershipDto.seesMembers. */
export interface ListedMemberDto extends MemberDto {
  /** Shows still ahead that this person is in, of those the caller can open. */
  showIds: string[]
}

/**
 * POST /workspaces/:id/members. For people with MembershipDto.canInvite. It only invites: every new address gets a row with
 * the status "invited", and the answer is the same whether or not somebody has an account with it. Whoever is not a club
 * admin can have LIMITS.openInvitesPerCoordinator without an answer.
 */
export const addMembersByEmailSchema = z.object({
  emails: z
    .array(emailAddress(why("email/wrong")))
    .min(1, { error: why("email/none") })
    .max(LIMITS.emailsPerRequest, { error: why("email/max", { max: LIMITS.emailsPerRequest }) }),
})
export type AddMembersByEmailInput = z.infer<typeof addMembersByEmailSchema>

export interface AddMembersResultDto {
  added: MemberDto[]
  skipped: { email: string; reason: "already-member" | "already-invited" }[]
}

/** Body of both /take-back routes. */
export const takeBackSchema = z.object({
  memberIds: z.array(idSchema).min(1, { error: why("person/none") }).max(LIMITS.membersPerClub),
})
export type TakeBackInput = z.infer<typeof takeBackSchema>

/**
 * POST /workspaces/:id/invitations/take-back, for club admins: these addresses come off the club's list and its shows. In
 * the history it is one line. Whoever has joined meanwhile stays.
 *
 * POST /spaces/:id/members/take-back, for people who manage the show: undoes POST /spaces/:id/members. Whoever has a part,
 * a take, an answer or the role of an admin by now stays.
 */
export interface TakeBackResultDto {
  takenBackIds: string[]
}

/** Role and parts, of a club member or of somebody in a show. Which show or club the role is for: the route says it. */
const personFields = z
  .object({
    role: z.enum(ROLES).optional(),
    capabilities: z
      .array(partName)
      .max(LIMITS.capabilities)
      .refine(uniqueCaseInsensitive, { error: why("part/listed-twice") })
      .optional(),
  })
  .refine((v) => v.role !== undefined || v.capabilities !== undefined, { error: "Nothing to update" })

/** PATCH /workspaces/:id/members/:memberId. Everybody changes their own parts; club admins change everybody's. */
export const updateMemberSchema = personFields
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>

/* ------------------------------------------------------------------------- */
/* Spaces (UI word: "Show") and space members (UI word: "People")             */
/* ------------------------------------------------------------------------- */

export interface LineupSection {
  /** uuid generated by the server (crypto.randomUUID()). */
  id: string
  /** UI word: "Section" (e.g. "Demo", "Mixing", "Giao lưu"). */
  name: string
  /** Ordered. A song id appears in at most one section across the whole lineup. */
  songIds: string[]
}

export interface SpaceSummaryDto {
  id: string
  workspaceId: string
  name: string
  description: string
  eventAt: string
  venue: string
  cover: Cover
  version: number
  memberCount: number
  /** Songs in the lineup (finalized). */
  lineupCount: number
  /** Songs still in Ideas. */
  ideaCount: number
  /** The caller's space role; null when the caller is not a space member (e.g. a workspace admin not added). */
  myRole: Role | null
  /** Workspace admin OR space admin. */
  canManage: boolean
  /** Lineup songs where the caller is on at least one part. */
  mySongCount: number
  /** Length of the lineup. A song without a length counts as ASSUMED_SONG_SEC. */
  lineupSeconds: number
  /** At least one song of the lineup has no length, so that `lineupSeconds` is a guess: say "about". */
  lineupEstimated: boolean
}

export interface SpaceDto extends SpaceSummaryDto {
  lineup: LineupSection[]
}

export const createSpaceSchema = z.object({
  name: requiredLine(LIMITS.nameMax, "show-name"),
  eventAt: isoInstant,
  venue: optionalLine(LIMITS.venueMax, "venue").default(""),
  description: optionalText(LIMITS.descriptionMax, "description").default(""),
  /** Omitted = the ink the club's other shows use least. */
  cover: coverSchema.optional(),
  language: onScreen,
})
export type CreateSpaceInput = z.infer<typeof createSpaceSchema>

/**
 * PATCH /spaces/:id. For a show that is over (logic.isOverForAdmins) only a club admin can choose a date that makes it a
 * coming one again: 403 show/over for its own admins. They can still correct everything else.
 */
export const updateSpaceSchema = z.object({
  version,
  name: requiredLine(LIMITS.nameMax, "show-name"),
  eventAt: isoInstant,
  venue: optionalLine(LIMITS.venueMax, "venue"),
  description: optionalText(LIMITS.descriptionMax, "description"),
  /** Omitted = keep the current cover. */
  cover: coverSchema.optional(),
})
export type UpdateSpaceInput = z.infer<typeof updateSpaceSchema>

export interface SpaceMemberDto {
  memberId: string
  name: string
  avatarUrl: string | null
  capabilities: string[]
  /**
   * Who filled in `capabilities` for them, or corrected them. Only for people who manage the show and on your own row; null
   * for everyone else, and when they did it themselves or nobody has.
   */
  partsBy: WriterDto | null
  /**
   * The caller may change `capabilities`: a club admin everybody's, an admin of this show only while the person has not
   * chosen any themselves (none yet, or filled in by somebody else). When a club admin corrects parts that the person has
   * chosen, `partsBy` names that club admin and this stays false for the admins of the show. Always true on your own row;
   * people who do not manage the show save theirs with PATCH /workspaces/:id/members/:memberId.
   */
  partsOpen: boolean
  role: Role
}

export const addSpaceMembersSchema = z.object({
  memberIds: z.array(idSchema).min(1, { error: why("person/none") }).max(LIMITS.emailsPerRequest),
})
export type AddSpaceMembersInput = z.infer<typeof addSpaceMembersSchema>

export interface AddSpaceMembersResultDto {
  added: SpaceMemberDto[]
}

/**
 * PATCH /spaces/:id/members/:memberId. For people who manage the show. `role` is the role in this show.
 * `capabilities` are the person's parts in the whole club; without SpaceMemberDto.partsOpen it answers 403.
 */
export const updateSpaceMemberSchema = personFields
export type UpdateSpaceMemberInput = z.infer<typeof updateSpaceMemberSchema>

export interface MemberImpactDto {
  parts: { songId: string; songTitle: string; partName: string }[]
  upcomingRehearsals: { id: string; startsAt: string; location: string }[]
  /** Things that nobody else is down to bring, and that they have not refused. Empty once the show is over. */
  gear: string[]
}

/**
 * DELETE /spaces/:id/members/:memberId. 404 person/not-here when they are not in the show, as for PATCH and /impact. The
 * server remembers role, parts, readiness, likes, own keys, rehearsal answers and what they were bringing
 * for 15 minutes (in memory: a restart forgets them). null when somebody leaves by themselves: they cannot undo it without
 * access.
 */
export interface RemoveSpaceMemberResultDto {
  undoId: string | null
}

/** Body of all /restore routes. 404 too-late-to-undo when it is unknown, used already, too old or about something else. */
export const undoSchema = z.object({ undoId: idSchema })
export type UndoInput = z.infer<typeof undoSchema>

/**
 * POST /spaces/:id/members/:memberId/restore. For people who manage the show. Nobody is taken off a part. When the person is
 * in the show again already, they only get back their places on parts that are still empty: no role, no takes, no answers.
 */
export interface RestoreSpaceMemberResultDto {
  /** Songs they were on that are gone, or where their part is gone or full. */
  skippedSongs: number
  /** Rehearsals they had answered that have another time or place now, so they need to answer again. */
  skippedRehearsals: number
  /** Things they were bringing and are not down for any more: somebody new brings them, or nobody has to. */
  skippedThings: number
}

/* ------------------------------------------------------------------------- */
/* Songs, parts, lineup                                                        */
/* ------------------------------------------------------------------------- */

export interface SongPart {
  /** Stable id inside the song (uuid). New parts sent without id get one from the server. */
  id: string
  name: string
  /** Member ids (workspace Member.id). Every id must be a member of this space. */
  memberIds: string[]
}

/** A named moment in the recording ("Chorus", 88). Shared by the show, used for practice loops. */
export interface SongCue {
  id: string
  label: string
  atSec: number
}

/** One person's own word on a song: a like while it is an idea, readiness and a comfortable key once they are on it. */
export interface SongTakeDto {
  memberId: string
  liked: boolean
  readiness: Readiness | null
  /** The key that suits this person, e.g. "Dm". A suggestion for the show key, never applied by itself. */
  tone: string | null
}

export interface PersonRefDto {
  memberId: string
  name: string
}

/** Who said something in the place of somebody else. */
export interface WriterDto {
  /** null once they have left the club. It is still not the person's own word. */
  memberId: string | null
  /** As it was then. FORMER_MEMBER when memberId is null. */
  name: string
}

export interface SongDto {
  id: string
  spaceId: string
  title: string
  artist: string
  /** Where to listen (UI: "Recording"). YouTube, SoundCloud and Spotify links play inside the app. */
  recordingUrl: string | null
  durationSec: number | null
  /** Chosen by a person, else derived from title and artist (logic.coverFor), so a song looks the same in every show. */
  cover: Cover
  /** Ascending by atSec. Cleared when the recording changes. */
  cues: SongCue[]
  /** Lyrics/chords/arrangement doc (UI: "Sheet"). */
  chartUrl: string | null
  /** Key of the recording, so singers know how far the show key is from what they hear. */
  recordingTone: string | null
  /** Performance key (UI: "Key"). */
  tone: string | null
  /** Mid-song key change target (UI: "Key change"), e.g. "D". */
  toneChange: string | null
  /** How fast we play it, in beats per minute. The beat is a quarter note, in 6/8 and 12/8 a dotted one. */
  tempo: number | null
  /** Time signature. null = nobody said; the metronome then counts to four. */
  meter: Meter | null
  notes: string
  parts: SongPart[]
  /** What people said about this song. No entry = nothing said yet. */
  takes: SongTakeDto[]
  proposedBy: PersonRefDto | null
  updatedBy: PersonRefDto | null
  version: number
  createdAt: string
  updatedAt: string
}

const nullableTempo = z
  .number()
  .int({ error: why("number/whole") })
  .min(LIMITS.tempoMin, { error: why("tempo/range", { min: LIMITS.tempoMin, max: LIMITS.tempoMax }) })
  .max(LIMITS.tempoMax, { error: why("tempo/range", { min: LIMITS.tempoMin, max: LIMITS.tempoMax }) })
  .nullable()
const nullableMeter = z.enum(METERS).nullable()

export const createSongSchema = z.object({
  title: requiredLine(LIMITS.titleMax, "song-title"),
  artist: optionalLine(LIMITS.titleMax, "artist").default(""),
  recordingUrl: nullableUrl.optional().transform((v) => v ?? null),
  durationSec: nullableSeconds.optional().transform((v) => v ?? null),
  recordingTone: nullableShort(LIMITS.toneMax, "recording-key").optional().transform((v) => v ?? null),
  chartUrl: nullableUrl.optional().transform((v) => v ?? null),
  tone: nullableShort(LIMITS.toneMax, "key").optional().transform((v) => v ?? null),
  toneChange: nullableShort(LIMITS.toneMax, "key-change").optional().transform((v) => v ?? null),
  tempo: nullableTempo.optional().transform((v) => v ?? null),
  meter: nullableMeter.optional().transform((v) => v ?? null),
  notes: optionalText(LIMITS.notesMax, "notes").default(""),
  /** Admin only: put the new song straight into the lineup at the end of this section. */
  sectionId: idSchema.optional(),
})
export type CreateSongInput = z.infer<typeof createSongSchema>

export const songPartInputSchema = z.object({
  id: idSchema.optional(),
  name: partName,
  memberIds: z
    .array(idSchema)
    .max(LIMITS.membersPerPart, { error: why("person/max", { max: LIMITS.membersPerPart }) })
    .refine((ids) => new Set(ids).size === ids.length, { error: why("person/twice") }),
})
export type SongPartInput = z.infer<typeof songPartInputSchema>

export const updateSongSchema = z.object({
  version,
  title: requiredLine(LIMITS.titleMax, "song-title"),
  artist: optionalLine(LIMITS.titleMax, "artist"),
  recordingUrl: nullableUrl,
  durationSec: nullableSeconds,
  recordingTone: nullableShort(LIMITS.toneMax, "recording-key"),
  chartUrl: nullableUrl,
  tone: nullableShort(LIMITS.toneMax, "key"),
  toneChange: nullableShort(LIMITS.toneMax, "key-change"),
  /** Omitted = keep it, so a page that was open before tempo existed does not wipe it. */
  tempo: nullableTempo.optional(),
  meter: nullableMeter.optional(),
  notes: optionalText(LIMITS.notesMax, "notes"),
  /** Omitted = keep the current cover. */
  cover: coverSchema.optional(),
  parts: z.array(songPartInputSchema).max(LIMITS.partsPerSong, { error: why("part/max", { max: LIMITS.partsPerSong }) }),
})
export type UpdateSongInput = z.infer<typeof updateSongSchema>

/** PATCH /spaces/:id/songs/:songId/me — the caller's own take. Omitted fields stay as they are. */
export const updateMySongSchema = z
  .object({
    liked: z.boolean().optional(),
    /** null clears it. Only people on a part can set readiness. */
    readiness: z.enum(READINESS).nullable().optional(),
    tone: nullableShort(LIMITS.toneMax, "key").optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { error: "Nothing to update" })
export type UpdateMySongInput = z.infer<typeof updateMySongSchema>

/** PUT /spaces/:id/songs/:songId/cues — anyone in the show may mark the song up. */
export const setCuesSchema = z.object({
  cues: z
    .array(
      z.object({
        id: idSchema.optional(),
        label: requiredLine(LIMITS.cueLabelMax, "marker-name"),
        atSec: z.number().min(0).max(LIMITS.songMaxSeconds),
      }),
    )
    .max(LIMITS.cuesPerSong, { error: why("marker/max", { max: LIMITS.cuesPerSong }) }),
})
export type SetCuesInput = z.infer<typeof setCuesSchema>

export interface DuplicateSongDto {
  id: string
  title: string
  artist: string
  proposedByName: string | null
  finalized: boolean
}

export const finalizeSongSchema = z.object({
  sectionId: idSchema,
  /** Position inside the section; omitted = append at the end. */
  index: z.number().int().min(0).optional(),
})
export type FinalizeSongInput = z.infer<typeof finalizeSongSchema>

export const moveSongSchema = z.object({
  songId: idSchema,
  sectionId: idSchema,
  /** Target index inside the target section AFTER removing the song from its current place. */
  index: z.number().int().min(0),
})
export type MoveSongInput = z.infer<typeof moveSongSchema>

export const sectionNameSchema = z.object({ name: requiredLine(LIMITS.partNameMax, "section-name") })
export type SectionNameInput = z.infer<typeof sectionNameSchema>

export const moveSectionSchema = z.object({ index: z.number().int().min(0) })
export type MoveSectionInput = z.infer<typeof moveSectionSchema>

export interface LineupResultDto {
  lineup: LineupSection[]
  /** Set by unfinalize: how many rehearsals the song was taken out of. */
  removedFromRehearsals?: number
}

/**
 * DELETE /spaces/:id/songs/:songId. For 15 minutes POST /spaces/:id/songs/:songId/restore with `undoId` brings the song back
 * and answers with the SongDto: the same id, who suggested it, the parts, markers and takes of everybody who is still in the
 * show. It comes back as an idea, also when it was in the setlist. For whoever deleted it, also when they do not manage the
 * show. 409 song/duplicate when somebody has added the same song since.
 */
export interface DeleteSongResultDto extends LineupResultDto {
  undoId: string
}

export interface CreateSongResultDto {
  song: SongDto
  /** Present when sectionId was given (song went straight into the lineup). */
  lineup?: LineupSection[]
}

/* ------------------------------------------------------------------------- */
/* Finding songs                                                              */
/* ------------------------------------------------------------------------- */

/** One search or paste result: enough to add a song without typing. */
export interface TrackDto {
  title: string
  artist: string
  durationSec: number | null
  recordingUrl: string | null
}

/** A song the club has played or proposed before, from shows the caller can see. */
export interface ClubTrackDto extends TrackDto {
  songId: string
  spaceId: string
  spaceName: string
  tone: string | null
  toneChange: string | null
  tempo: number | null
  meter: Meter | null
  recordingTone: string | null
  chartUrl: string | null
}

/** GET /workspaces/:id/songs/search?q=&scope= — scope "club" leaves the public catalogue alone (catalog is empty). */
export const songSearchQuerySchema = z.object({
  q: z.string().trim().min(LIMITS.searchMin, { error: why("search/short", { min: LIMITS.searchMin }) }).max(LIMITS.searchMax),
  scope: z.enum(["all", "club"]).default("all"),
})
export type SongSearchQuery = z.infer<typeof songSearchQuerySchema>
export interface SongSearchDto {
  club: ClubTrackDto[]
  catalog: TrackDto[]
  /** false when the public catalogue did not answer; club results are still valid. */
  catalogAvailable: boolean
}

/** GET /workspaces/:id/songs/lookup?url= */
export const songLookupQuerySchema = z.object({ url: httpUrl })
export type SongLookupQuery = z.infer<typeof songLookupQuerySchema>

/* ------------------------------------------------------------------------- */
/* Pictures of a show in Google Drive                                         */
/* ------------------------------------------------------------------------- */

/** Only this is kept of a link, never the address somebody pasted. */
export type { DriveRef } from "./links"

export interface PictureAlbumDto {
  id: string
  /** What an admin called it. "" = nothing. */
  name: string
  createdAt: string
  /** A shared folder. null: `files` are single pictures. */
  folder: DriveRef | null
  files: DriveRef[]
}

/** GET /spaces/:id/pictures. Newest album first. For everybody who may open the show, with no end. */
export interface ShowPicturesDto {
  albums: PictureAlbumDto[]
  /** This server can list a folder. false: show Google's own view at once and do not ask for the files. */
  listsFolders: boolean
}

/**
 * Answer of POST /spaces/:id/pictures, DELETE …/pictures/:albumId and POST …/pictures/:albumId/remove: the albums that are new
 * or different now, in the order of the page. Empty when the album went. For 15 minutes POST …/pictures/undo with `undoId`
 * (undoSchema) takes back this change and nothing that came after it, only for the person who made it. 204.
 */
export interface PicturesChangedDto {
  albums: PictureAlbumDto[]
  undoId: string
}

export type DriveFileType = "image" | "video" | "pdf"
export interface DriveFileDto extends DriveRef {
  name: string
  type: DriveFileType
}
export interface DriveFolderDto extends DriveRef {
  name: string
}
/** GET /spaces/:id/pictures/:albumId/files. What to show for an album that is a folder; 404 for one of single pictures. */
export type FolderViewDto =
  | {
      show: "pictures"
      /** What the folder is called in Drive. */
      name: string
      files: DriveFileDto[]
      folders: DriveFolderDto[]
      /** Drive has more than LIMITS.filesPerFolder, or did not answer for the rest. */
      more: boolean
    }
  /** Google says that it is not there or not shared. */
  | { show: "closed" }
  /** Google's own view: this server has no key, Google refused it, or it did not answer. */
  | { show: "google" }

const driveLink = z
  .string()
  .trim()
  .max(LIMITS.urlMax, { error: why("link/too-long", { max: LIMITS.urlMax }) })
  .transform((value, ctx) => {
    const link = parseDriveLink(value)
    if (link) return link
    const isHidden = /^https?:/i.test(value) && !isPlainUrl(value)
    ctx.addIssue({
      code: "custom",
      message: isHidden ? why("link/hidden") : isGooglePhotos(value) ? why("link/google-photos") : why("link/not-drive"),
    })
    return z.NEVER
  })
const albumName = optionalLine(LIMITS.nameMax, "album-name")

/** POST /spaces/:id/pictures. All or nothing: one bad link refuses the request and says which ("body.links.3"). */
export const addPicturesSchema = z.object({
  links: z
    .array(driveLink)
    .min(1, { error: why("picture/none") })
    .max(LIMITS.picturesPerAlbum, { error: why("picture/max", { max: LIMITS.picturesPerAlbum }) }),
  /** One for each album of links.albumsIn(links), in its order. Missing or "" = no name. */
  names: z
    .array(albumName)
    .max(LIMITS.albumsPerShow, { error: why("album/max", { max: LIMITS.albumsPerShow }) })
    .default([]),
  /** An album of single pictures that the files go into; their entry in `names` is left aside. Folders are always albums of their own. */
  albumId: idSchema.optional(),
})
export type AddPicturesInput = z.input<typeof addPicturesSchema>
/** What the server gets: every link as a DriveLink. */
export type AddPicturesParsed = z.output<typeof addPicturesSchema>

/** PATCH /spaces/:id/pictures/:albumId. "" takes the name away. Answers with the PictureAlbumDto. */
export const renameAlbumSchema = z.object({ name: albumName })
export type RenameAlbumInput = z.infer<typeof renameAlbumSchema>

/** POST /spaces/:id/pictures/:albumId/remove: one picture of an album of single pictures. The last one takes the album along. */
export const removePictureSchema = z.object({
  driveId: z.string().regex(DRIVE_ID, { error: why("field/wrong") }),
})
export type RemovePictureInput = z.infer<typeof removePictureSchema>

/* ------------------------------------------------------------------------- */
/* Rehearsals                                                                  */
/* ------------------------------------------------------------------------- */

export interface RehearsalDto {
  id: string
  spaceId: string
  startsAt: string
  endsAt: string
  location: string
  note: string
  /** Whole cast (run-through / dress rehearsal): everyone in the show is called. */
  fullCast: boolean
  /** Run order. Empty only when fullCast=true, or after its songs were removed (warning "no-songs"). */
  songIds: string[]
  /** Derived server-side: fullCast ? all space members : union of memberIds on the parts of songIds. */
  calledMemberIds: string[]
  /**
   * Answers of called people. Show admins get all of them; everyone else only their own, because a note can say
   * why somebody is missing. Cleared when the time or place changes, so everyone else answers again; whoever moved it
   * keeps their own "yes". Correcting a rehearsal that stays in the past clears nothing. Notes go REPLY_NOTE_DAYS after the
   * rehearsal.
   * `setBy`: the show admin who wrote the answer down for them. null = the person answered themselves.
   */
  replies: { memberId: string; reply: RehearsalReply; note: string; setBy: WriterDto | null }[]
  /** Time and place before the latest move, shown for 72 hours after changedAt. */
  previous: { startsAt: string; endsAt: string; location: string } | null
  changedAt: string | null
  updatedBy: PersonRefDto | null
  version: number
  updatedAt: string
}

const rehearsalFields = {
  startsAt: isoInstant,
  endsAt: isoInstant,
  location: requiredLine(LIMITS.locationMax, "location"),
  note: optionalText(LIMITS.notesMax, "note").default(""),
  fullCast: z.boolean().default(false),
  songIds: z
    .array(idSchema)
    .max(LIMITS.songsPerRehearsal, { error: why("rehearsal/max-songs", { max: LIMITS.songsPerRehearsal }) })
    .refine((ids) => new Set(ids).size === ids.length, { error: why("song/twice") })
    .default([]),
}

type RehearsalShape = { startsAt: string; endsAt: string; fullCast: boolean; songIds: string[] }
const rehearsalRefinements = <T extends z.ZodType<RehearsalShape>>(schema: T) =>
  schema
    .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt), {
      error: why("time/end-first"),
      path: ["endsAt"],
    })
    .refine((v) => Date.parse(v.endsAt) - Date.parse(v.startsAt) <= LIMITS.rehearsalMaxHours * 3_600_000, {
      error: why("rehearsal/too-long", { max: LIMITS.rehearsalMaxHours }),
      path: ["endsAt"],
    })
    .refine((v) => v.fullCast || v.songIds.length > 0, {
      error: why("song/none"),
      path: ["songIds"],
    })

export const createRehearsalSchema = rehearsalRefinements(z.object(rehearsalFields))
export type CreateRehearsalInput = z.infer<typeof createRehearsalSchema>

export const updateRehearsalSchema = rehearsalRefinements(z.object({ ...rehearsalFields, version }))
export type UpdateRehearsalInput = z.infer<typeof updateRehearsalSchema>

/**
 * PUT /spaces/:id/rehearsals/:rehearsalId/me — the caller's own answer.
 * PUT /spaces/:id/rehearsals/:rehearsalId/replies/:memberId — an answer somebody gave by voice. For people who manage
 * the show, under the same rules (called, and not over). Nobody writes a reason for somebody else: `note` is dropped with
 * "yes" and "no", and with "late" it can only be the time when they will be there, "19:30" (422 for anything else). Nobody
 * takes back an answer of somebody else either: 422 for null. For the caller's own id it is the same as /me.
 * DELETE /spaces/:id/rehearsals/:rehearsalId/me/note: the caller's own note goes, the answer stays. At any time, also after
 * the rehearsal and for somebody who is not called any more. Answers with the RehearsalDto.
 */
export const replyRehearsalSchema = z.object({
  /** null takes the answer back. */
  reply: z.enum(REHEARSAL_REPLIES).nullable(),
  note: optionalText(LIMITS.replyNoteMax, "note").default(""),
  /**
   * What the page showed: the RehearsalDto's own values, untouched. When one of them is different now, the answer was meant for
   * another time or place: 409 conflict/stale-version, rehearsal/moved, with the rehearsal as `current`. Omitted = not
   * checked, because a page that was open before they existed does not send them.
   */
  startsAt: isoInstant.optional(),
  endsAt: isoInstant.optional(),
  location: z.string().max(LIMITS.locationMax).optional(),
})
export type ReplyRehearsalInput = z.infer<typeof replyRehearsalSchema>

/**
 * Answer of PUT …/replies/:memberId. For 15 minutes POST …/replies/:memberId/restore with `undoId` puts back what was there
 * before, with the person's own words, and answers with the RehearsalDto. 409 conflict/stale-version when they have answered since or
 * the rehearsal has moved.
 */
export interface SetReplyResultDto {
  rehearsal: RehearsalDto
  undoId: string
}

export type RehearsalWarning =
  /** A called person is in another rehearsal that overlaps (any show in this club). null = a show the caller cannot open. */
  | { type: "double-booked"; memberIds: string[]; spaceId: string | null }
  /** Another rehearsal uses the same location (case-insensitive) at an overlapping time. */
  | { type: "location-busy" }
  /** Called people who have not marked this whole time range as free. */
  | { type: "not-free"; memberIds: string[] }
  | { type: "in-past" }
  | { type: "after-show" }
  /** Not whole cast and no songs left (songs were removed from the lineup). */
  | { type: "no-songs" }

export interface RehearsalWriteResultDto {
  rehearsal: RehearsalDto
  /** Never blocking. Computed server-side across the whole club. */
  warnings: RehearsalWarning[]
}

/* ------------------------------------------------------------------------- */
/* What to bring to a show                                                    */
/* ------------------------------------------------------------------------- */

export interface GearBringerDto {
  memberId: string
  /** Missing: not for the reader to see. null: no answer yet for the day of the show as it is now. */
  answer?: GearAnswer | null
  /** Who wrote the answer down for them. null: it is their own word. Only together with `answer`. */
  setBy?: WriterDto | null
}

export interface GearThingDto {
  /** Also its address in every request: an instrument of the setlist has no id until somebody decides something about it. */
  name: string
  /**
   * What needs it in the setlist. null: nothing, or nothing any more. `together`: the song with the most people playing it at
   * once, from two on.
   */
  setlist: { songs: number; together: { song: string; players: number } | null } | null
  /** An admin added it: it stays without songs and without people. */
  isAdded: boolean
  note: string
  /** Already at the venue, so nobody brings it. */
  atVenue: boolean
  /** It was already at this place, and the show has another one now. */
  wasAt: string | null
  /** logic.gearIsOpen, from the server: a member's copy leaves out who has said no, so the page cannot tell. */
  isOpen: boolean
  /** Ticked for the day of the show. */
  isHere: boolean
  /** In the order they were chosen. Without those who have said no, for members: they see only their own "no". */
  bringers: GearBringerDto[]
}

/**
 * GET /spaces/:id/gear. For everybody who may open the show, with no end. What the setlist needs in the club's order, then
 * the rest by age. Of a show that is over only what somebody had decided.
 */
export interface GearDto {
  /** ISO instant. null: none, or it was for another day of the show. */
  bringBy: string | null
  /** An answer was given for another day of the show and not renewed. */
  dayChanged: boolean
  things: GearThingDto[]
  /** Instruments of the setlist that an admin took off the list, for "Add gear". Empty for members. */
  off: string[]
}

/**
 * Answer of every change. For 15 minutes POST /spaces/:id/gear/undo with `undoId` (undoSchema) puts everything back as it was,
 * answers of others included, only for the admin who made the change. 409 changed-meanwhile when somebody has changed one of
 * these things since. null: nothing to undo this way (a tick, one's own answer).
 */
export interface GearWriteResultDto {
  gear: GearDto
  undoId: string | null
}

/** "🎸" alone is no name: nothing of it is left to compare. */
const thing = optionalLine(LIMITS.gearNameMax, "thing").refine((name) => normalizeText(name) !== "", {
  error: why("field/missing", { field: "thing" }),
})
/** The show's own `eventAt`, as the page showed it. On another day by now: 409 gear/moved. Another hour changes nothing. */
const shownDay = { eventAt: isoInstant }
/**
 * What the page showed at the tap. Something else stands there now: 409 changed-meanwhile. The show has another day or venue:
 * 409 gear/moved. Nothing is written then, and `current` is the list as it is now.
 */
const seen = z.object({
  memberIds: z.array(idSchema).max(LIMITS.membersPerClub),
  atVenue: z.boolean(),
  venue: z.string().max(LIMITS.venueMax),
  ...shownDay,
})

/** POST /spaces/:id/gear, for people who manage the show, as every route here but /gear/me. */
export const addGearSchema = z.object({ name: thing })
export type AddGearInput = z.infer<typeof addGearSchema>

/**
 * PATCH /spaces/:id/gear: when everything has to be there. 422 gear/after-start unless it is before the show, 422 time/past
 * for a day before today while the show is ahead. `seen.bringBy`: the time that the page showed.
 */
export const gearTimeSchema = z.object({
  bringBy: isoInstant.nullable(),
  seen: z.object({ bringBy: isoInstant.nullable(), ...shownDay }),
})
export type GearTimeInput = z.infer<typeof gearTimeSchema>

/**
 * PATCH /spaces/:id/gear/thing: exactly one of the four. `seen` is compared for `atVenue` and `isOff`. `atVenue: true` and
 * `isOff` take the people off; `isHere: true` is refused before the day it has to be there (logic.bringDay).
 */
export const changeGearSchema = z
  .object({
    thing,
    seen,
    note: optionalLine(LIMITS.gearNoteMax, "note").optional(),
    atVenue: z.boolean().optional(),
    isHere: z.boolean().optional(),
    isOff: z.literal(true).optional(),
  })
  .refine((c) => [c.note, c.atVenue, c.isHere, c.isOff].filter((v) => v !== undefined).length === 1, {
    error: "Change one thing at a time",
  })
export type ChangeGearInput = z.infer<typeof changeGearSchema>

/**
 * PUT /spaces/:id/gear/people. `memberIds`: who brings the thing from now on, [] for nobody. All choices or none. Whoever
 * stays keeps their answer. An admin who chooses themselves for one thing has said yes; among several things at once it is
 * not their word yet, so they are asked like everybody else.
 */
export const gearPeopleSchema = z.object({
  choices: z
    .array(
      z.object({
        thing,
        memberIds: z
          .array(idSchema)
          .max(LIMITS.peoplePerThing, { error: why("gear/max-people", { max: LIMITS.peoplePerThing }) })
          .refine((ids) => new Set(ids).size === ids.length, { error: why("person/twice") }),
        seen,
      }),
    )
    .min(1)
    .max(LIMITS.gearPerShow),
})
export type GearPeopleInput = z.infer<typeof gearPeopleSchema>

/**
 * PUT /spaces/:id/gear/me: the caller's own answer. A "yes" to an open thing they are not down for takes it. 403 for whoever
 * is not in the show, and once it is over.
 * PUT /spaces/:id/gear/answers/:memberId: an answer somebody gave by voice. For the caller's own id it is their own word.
 */
export const gearAnswerSchema = z.object({ thing, answer: z.enum(GEAR_ANSWERS), ...shownDay })
export type GearAnswerInput = z.infer<typeof gearAnswerSchema>

/* ------------------------------------------------------------------------- */
/* Availability (per club member, not per show)                               */
/* ------------------------------------------------------------------------- */

export interface TimeRangeDto {
  startsAt: string
  endsAt: string
}

export interface SlotDto extends TimeRangeDto {
  id: string
}

/** What admins changed in this person's free time, until the person agrees, changes it or puts it back. */
export interface FreeTimeHelpDto {
  /** Everybody who did, the latest last. */
  by: WriterDto[]
  /** The latest change. Goes back with "agree". */
  at: string
  /** Ascending, without what is over. At least one of the two has something. */
  added: TimeRangeDto[]
  removed: TimeRangeDto[]
}

/** GET /workspaces/:id/members/:memberId/availability. For the person, club admins, and admins of a show they are in that is not over. */
export interface FreeTimeDto {
  /** Those that intersect the range, ascending. */
  slots: SlotDto[]
  /** Whatever the range is. null = all of it is the person's own word. */
  help: FreeTimeHelpDto | null
}

const slotSchema = z
  .object({ startsAt: isoInstant, endsAt: isoInstant })
  .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt), {
    error: why("time/end-first"),
    path: ["endsAt"],
  })
  .refine((v) => Date.parse(v.endsAt) - Date.parse(v.startsAt) <= LIMITS.slotMaxHours * 3_600_000, {
    error: why("free-time/too-long", { max: LIMITS.slotMaxHours }),
    path: ["endsAt"],
  })

const freeTimeRanges = z.array(slotSchema).max(LIMITS.freeTimeRangesPerChange)

/**
 * POST /workspaces/:id/members/:memberId/availability/changes → 204. `remove` first, then `add`, all of it or nothing. The
 * hours need not be blocks: one out of the middle of an evening leaves two. Sent twice it changes nothing more.
 */
export const changeFreeTimeSchema = z
  .object({ add: freeTimeRanges, remove: freeTimeRanges })
  .refine((v) => v.add.length + v.remove.length > 0, { error: "A change needs a range" })
export type ChangeFreeTimeInput = z.infer<typeof changeFreeTimeSchema>

/** "That's right": the caller's free time is their own word again. `at` of the help they saw: a newer one stays. */
export const agreeFreeTimeSchema = z.object({ at: isoInstant })
export type AgreeFreeTimeInput = z.infer<typeof agreeFreeTimeSchema>

/**
 * POST /workspaces/:id/members/:memberId/availability/put-back. For the person and whoever may fill it in for them. All that
 * others changed goes, whoever it was; what the person has said themselves stays. For 15 minutes POST …/availability/restore
 * with `undoId` brings it back as what it was, with the names of everybody who helped.
 */
export interface PutBackFreeTimeResultDto {
  undoId: string
}

export const rangeQuerySchema = z
  .object({ from: isoInstant, to: isoInstant })
  .refine((v) => Date.parse(v.to) > Date.parse(v.from), { error: "`to` must be after `from`", path: ["to"] })
  .refine((v) => Date.parse(v.to) - Date.parse(v.from) <= LIMITS.rangeMaxDays * 86_400_000, {
    error: `Range can be at most ${LIMITS.rangeMaxDays} days`,
    path: ["to"],
  })
export type RangeQuery = z.infer<typeof rangeQuerySchema>

/** GET /spaces/:id/availability. For people who manage the show, its own admins only until it is over (403 show/over). */
export interface SpaceAvailabilityDto {
  /** One entry per space member (members with no slots get an empty array). */
  members: {
    memberId: string
    slots: SlotDto[]
    /** When a rehearsal of another show needs them. Which show stays out: the reader may not be in it. */
    busy: TimeRangeDto[]
    help: FreeTimeHelpDto | null
  }[]
}

/* ------------------------------------------------------------------------- */
/* Home                                                                       */
/* ------------------------------------------------------------------------- */

export interface HomeSongDto {
  songId: string
  title: string
  tone: string | null
  toneChange: string | null
  recordingUrl: string | null
  cover: Cover
  myParts: string[]
  myReadiness: Readiness | null
}

/** Something the caller is down to bring. */
export interface HomeThingDto {
  name: string
  note: string
  answer: GearAnswer | null
  setBy: WriterDto | null
}

export interface HomeShowDto {
  space: SpaceSummaryDto
  /** Lineup songs where the caller is on a part, in running order. */
  songs: HomeSongDto[]
  /** Up to 5 upcoming rehearsals (endsAt > now) where the caller is called, ascending. `replies` has only the caller's. */
  nextRehearsals: RehearsalDto[]
  /** Only what the caller brings, by age, without what is ticked as here. */
  gear: { bringBy: string | null; things: HomeThingDto[] }
}

export interface HomeDto {
  /** Spaces the caller is a member of with eventAt >= now - 24h, ascending by eventAt. */
  shows: HomeShowDto[]
  /** Caller has at least one free-time slot ending in the next 14 days. */
  hasUpcomingAvailability: boolean
  /** What admins changed in the caller's free time, while it waits for their word. */
  freeTimeHelp: FreeTimeHelpDto | null
}

/* ------------------------------------------------------------------------- */
/* Club admins: overview, charts, history                                     */
/* ------------------------------------------------------------------------- */

/** How ready the people on the lineup's songs say they are. One person on two songs counts twice. */
export interface ReadinessCountDto {
  ready: number
  nearly: number
  learning: number
  /** Has not said. */
  unsaid: number
}

export interface OverviewRehearsalDto {
  id: string
  startsAt: string
  endsAt: string
  location: string
  called: number
  yes: number
  late: number
  no: number
  /** Called, but no answer yet. Sorted by name. */
  waitingFor: PersonRefDto[]
}

export interface OverviewShowDto {
  space: SpaceSummaryDto
  /** Lineup songs with a part that has nobody, or without parts. Same rule as the show's to-do list. */
  needPeople: number
  /** Lineup songs without a key or a recording. */
  incomplete: number
  /** Lineup songs in no upcoming rehearsal. */
  notRehearsed: number
  /** Lineup songs that have everyone, and everyone on them says they are ready. */
  readySongs: number
  /** People on a part who have not said how ready they are, for one of their songs or more. */
  silent: number
  /** People on a part who have marked no free time for the next FREE_DAYS_AHEAD days. */
  noFreeTime: PersonRefDto[]
  /** Up to 3 that are not over, soonest first. */
  rehearsals: OverviewRehearsalDto[]
  gear: {
    bringBy: string | null
    /** How many things are on the list, and how many of them are ticked as here. */
    things: number
    here: number
    /** Names of the open ones (logic.gearIsOpen), in the order of the list. */
    nobody: string[]
    /** Who is down to bring something that is not here and has not said whether they can. Sorted by name. */
    silent: PersonRefDto[]
  }
}

export interface OverviewClashDto {
  /** The one that calls fewer people comes first: moving it is less trouble. */
  rehearsals: [ClashingRehearsalDto, ClashingRehearsalDto]
  /** Called to both. Sorted by name. */
  people: PersonRefDto[]
}
interface ClashingRehearsalDto {
  id: string
  spaceId: string
  startsAt: string
  called: number
}

/**
 * What the numbers of the overview and the charts cover. "club": a club admin, everything. "shows": somebody who runs
 * shows without being a club admin (a coordinator). They get only the shows they are an admin of, and "people" means
 * the people in those shows. Nothing about other shows may be in the answer, also not as a number. Everybody else: 403.
 */
export type InsightScope = "club" | "shows"

/** GET /workspaces/:id/overview. Everything an admin has to look after, over all shows in their scope. */
export interface ClubOverviewDto {
  scope: InsightScope
  /** Signed-in members, you included. */
  joined: number
  /** Added by email, not joined yet. */
  invited: number
  /** Signed-in members who are in no show that is still ahead. Sorted by name. Empty for the scope "shows". */
  inNoShow: PersonRefDto[]
  /** Signed-in members on no song of an upcoming lineup. Sorted by name. */
  noSong: PersonRefDto[]
  /** Signed-in members who have not said what they can play. Sorted by name. */
  noParts: PersonRefDto[]
  /** Shows that are not over, soonest first. */
  shows: OverviewShowDto[]
  /** Rehearsals of these shows that overlap and need the same people, soonest first. One entry for each that could move. */
  clashes: OverviewClashDto[]
  /** People who ask to join and wait for an answer. 0 for the scope "shows". */
  requests: number
  /** AI answers that members reported in the last 30 days. 0 for the scope "shows". */
  reportedAnswers: number
}

export const statsQuerySchema = z.object({ range: z.enum(STATS_RANGES).default("weeks") })
export type StatsQuery = z.infer<typeof statsQuerySchema>

export interface StatsReadinessDto extends ReadinessCountDto {
  spaceId: string
  name: string
  eventAt: string
}

export interface StatsFreeTimeDto {
  /**
   * Whose free time this is. "club": everybody who has joined. "shows": those of them who are in a show that the reader runs
   * and that is not over. So it can be fewer than ClubStatsDto.members.
   */
  people: number
  /** Of these, who marked any free time in the window. */
  marked: number
  /**
   * How many people are free for the whole hour, on average over the next two such weekdays (one decimal; today
   * counts only for hours that have not begun). Every weekday × hour of the whole day, also the zeros.
   * weekday: 1 = Monday … 7 = Sunday, club time.
   */
  cells: { weekday: number; hour: number; people: number }[]
  /** The two hours in a row when most people are free from start to end. null when nobody is free that long. */
  best: {
    weekday: number
    fromHour: number
    toHour: number
    people: number
    /** The next two times it comes, soonest first. */
    next: {
      startsAt: string
      people: number
      /** Rehearsals of shows in the scope that overlap these two hours. */
      booked: number
    }[]
  } | null
}

export interface StatsPartDto {
  name: string
  /** Lineup songs of upcoming shows that have this part. */
  songs: number
  /** Of those, songs where the part, or one of two with this name, has nobody yet. */
  open: number
  /** The soonest show with such a song. null when `open` is 0. */
  openIn: string | null
  /** Signed-in members who can do it, with the rule of the cast picker ("Guitar" fits "Electric guitar"). */
  people: number
  /** Of those, who chose exactly this part. The number in the club's settings. */
  chose: number
}

export interface StatsLoadDto {
  memberId: string
  name: string
  avatarUrl: string | null
  /** Lineup songs of upcoming shows they are on. */
  songs: number
  /** Upcoming shows those songs are in, soonest first. */
  shows: string[]
}

/** One week or month. `from` is its first day in club time, "2026-11-30". The last bin is the current one. */
interface StatsBin {
  from: string
}
export interface StatsRehearsalBinDto extends StatsBin {
  /** Rehearsals that are over. */
  rehearsals: number
  /** Answers of the people called. Who was called is worked out from today's cast. */
  yes: number
  late: number
  no: number
  silent: number
}
export interface StatsJoinedBinDto extends StatsBin {
  /** People who are in the club today and joined in this bin. */
  joined: number
  /** People who are in the club today and had joined by the end of this bin. */
  total: number
}
export interface StatsAiBinDto extends StatsBin {
  messages: number
}

/** GET /workspaces/:id/stats?range=. For club admins and people who run shows. The first four do not depend on the range. */
export interface ClubStatsDto {
  scope: InsightScope
  range: StatsRange
  members: number
  /** Shows that are not over, soonest first. Shows without people on songs are left out. */
  readiness: StatsReadinessDto[]
  freeTime: StatsFreeTimeDto
  /** Parts used in upcoming lineups or that somebody can do, in the club's order. */
  parts: StatsPartDto[]
  /** Everybody on at least one song, most songs first. */
  load: StatsLoadDto[]
  /** Of `members`, those on no song of an upcoming lineup. Not members - load: invited people can be on songs too. */
  withoutSong: number
  rehearsals: StatsRehearsalBinDto[]
  /** null for the scope "shows". */
  joined: StatsJoinedBinDto[] | null
  /** null for the scope "shows" and while the club does not use Lossify AI. Numbers only: never who asked or what. */
  ai: {
    /** Records are deleted after AI_LIMITS.auditDays, so "months" has only the months that are still complete. */
    bins: StatsAiBinDto[]
    /** Different people in these bins. Somebody who deleted their AI history or left is not counted. */
    people: number
    /** Share of the server's monthly allowance that this club used this calendar month, 0 to 1. */
    monthShare: number
  } | null
}

export const historyQuerySchema = z.object({
  group: z.enum(Object.keys(CLUB_EVENT_GROUPS) as [ClubEventGroup, ...ClubEventGroup[]]).optional(),
  /** `next` of the page before. */
  before: idSchema.optional(),
})
export type HistoryQuery = z.infer<typeof historyQuerySchema>

/** Who did what in the club. Written together with the change itself; nobody can edit or delete it. */
export interface ClubEventDto {
  id: string
  at: string
  kind: ClubEventKind
  /** Name at that time. FORMER_MEMBER once their account is deleted. */
  actorName: string
  actorIsYou: boolean
  /**
   * Whom or what it is about, by the name at that time: a person or a show; for `via` "request" the club admin who accepted.
   * null when it is about the actor or the club, and for a person who never signed in or whose account is deleted.
   */
  subject: string | null
  /** Set while the show still exists. */
  spaceId: string | null
  /** show-admin-added and show-admin-removed: which show, by the name it has now or had last. */
  showName: string | null
  /** Old and new value, for club-renamed and show-changed ("2026-12-13T12:30:00.000Z" for a date). */
  changes: { field: "name" | "date" | "venue"; before: string; after: string }[]
  /** members-added, invitations-taken-back, requests-declined: how many. */
  count: number | null
  /** member-joined: how they got in. */
  via: "link" | "email" | "request" | null
}

/** GET /workspaces/:id/history. Newest first. */
export interface ClubHistoryDto {
  events: ClubEventDto[]
  /** Ask for the next page with ?before=. null = that was all. */
  next: string | null
}

/* ------------------------------------------------------------------------- */
/* Calendar link                                                              */
/* ------------------------------------------------------------------------- */

/** GET / POST / DELETE /workspaces/:id/calendar-link. Private address that calendar apps subscribe to. */
export interface CalendarLinkDto {
  url: string | null
}

/* ------------------------------------------------------------------------- */
/* Errors: RFC 9457 problem+json                                              */
/* ------------------------------------------------------------------------- */

export const PROBLEM_CODES = [
  "validation/failed",
  "auth/required",
  "auth/session-expired",
  "auth/invalid-credential",
  "auth/dev-login-disabled",
  "origin/forbidden",
  "forbidden",
  "not-found",
  "rate-limited",
  "conflict/stale-version",
  "conflict/duplicate",
  "song/duplicate",
  "song/already-finalized",
  "song/not-finalized",
  "section/duplicate-name",
  "section/not-empty",
  "section/not-found",
  "member/not-in-space",
  "space/duplicate-name",
  "rehearsal/duplicate",
  "slot/in-past",
  "limit/reached",
  "workspace/last-admin",
  /** Somebody who is in a club cannot start another one. */
  "workspace/already-in",
  /** A club can be deleted only by the last person in it. */
  "workspace/not-empty",
  "invite/invalid",
  "invite/expired",
  "ai/unavailable",
  "ai/consent-required",
  "ai/limit-reached",
  "ai/busy",
  "ai/proposal-closed",
  "internal",
  "unavailable",
] as const
export type ProblemCode = (typeof PROBLEM_CODES)[number]

export interface FieldErrorDto extends Partial<Because> {
  /** Dot path into the request, e.g. "body.endsAt", "body.parts.2.name", "query.from". */
  path: string
  /** In English, for logs and scripts. People read the sentence for `reason`. */
  message: string
}

export interface ProblemDto extends Partial<Because> {
  /** "about:blank" or "https://lossify.app/problems/<code with / replaced by ->". */
  type: string
  title: string
  status: number
  code: ProblemCode
  /** In English, for logs and scripts. People read the sentence for `reason`. */
  detail?: string
  instance?: string
  traceId?: string
  /** validation/failed only. */
  errors?: FieldErrorDto[]
  /** conflict/stale-version: the current server entity (SongDto | RehearsalDto | SpaceDto). */
  current?: unknown
  /** song/duplicate: DuplicateSongDto; rehearsal/duplicate: RehearsalDto. */
  existing?: unknown
}

/* ------------------------------------------------------------------------- */
/* Realtime: SSE invalidation events                                          */
/* ------------------------------------------------------------------------- */

export const eventsQuerySchema = z.object({
  workspaceId: idSchema,
  /** The CLIENT_ID_HEADER of this tab, so that the server can say which changes are its own. */
  tab: z.string().max(64).optional(),
})
export type EventsQuery = z.infer<typeof eventsQuerySchema>

/** What changed. The client maps each entity to RTK Query tags (frontend/src/app/api/tags.ts). */
export const CHANGE_ENTITIES = [
  "workspace", // name, parts, both links, who may invite
  "members", // club roster, roles, capabilities
  "spaces", // space created / details edited / deleted
  "space-members", // people added/removed/role changed in a space
  "songs", // song created / edited / deleted (incl. parts)
  "lineup", // finalize / unfinalize / move / sections
  "gear", // who brings what to a show, answers, ticks, the bring-by time
  "rehearsals", // created / edited / deleted
  "availability", // a member's free time changed (ids = [memberId])
  "join-requests", // somebody asks to join, withdraws or gets an answer; only club admins get it
  "pictures", // albums of a show added / renamed / removed
] as const
export type ChangeEntity = (typeof CHANGE_ENTITIES)[number]

export interface WireEvent {
  v: 1
  /** `${epoch}-${seq}`; also the SSE `id:` line. */
  id: string
  /** Server ISO instant. */
  at: string
  entity: ChangeEntity
  action: "created" | "updated" | "deleted" | "changed"
  workspaceId: string
  /** Set for space-scoped entities; the hub only delivers these to viewers who can see the space. */
  spaceId?: string
  /** Only for free time: whose it is. Only that person and whoever may see their free time get the event. */
  ids?: string[]
  /** This very tab made the change and has loaded it already. Whose change it is otherwise is never said. */
  yours?: true
}
