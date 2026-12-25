/**
 * Lossify shared pure logic (v1). No I/O, no framework imports.
 *
 * CANONICAL COPY: <repo>/contracts/logic.ts  → synced to backend/src/contracts and frontend/src/contracts.
 * Used by: backend services (authoritative), frontend optimistic updates, planners and badges.
 * Tests: <repo>/contracts/logic.test.ts (runs in the frontend Vitest suite).
 */
import { DEFAULT_PARTS, FORMER_PART_NAMES, INKS, LIMITS, MOTIFS, POLL_ANSWER_DAYS } from "./constants"
import type { GearAnswer, Meter, RehearsalReply } from "./constants"
import type { Language } from "./language"
import type { Cover, LineupSection, ProblemCode, RehearsalWarning, SongPart, SongTakeDto } from "./api"
import { because, type Because } from "./problems"

/* ------------------------------------------------------------------------- */
/* Errors                                                                     */
/* ------------------------------------------------------------------------- */

/** Thrown by lineup helpers. The backend maps it to an AppError with the same code (409 unless noted). */
export class LogicError extends Error {
  readonly code: ProblemCode
  readonly because: Because
  constructor(code: ProblemCode, because: Because) {
    super(because.reason)
    this.name = "LogicError"
    this.code = code
    this.because = because
  }
}

/* ------------------------------------------------------------------------- */
/* Text                                                                       */
/* ------------------------------------------------------------------------- */

/** Lowercase, strip Vietnamese diacritics (incl. đ), drop punctuation, collapse spaces. */
export function normalizeText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ")
}

/** Draws nothing or turns the text around it. An emoji keeps the characters that hold its pieces together. */
const UNSEEN =
  /(\p{Extended_Pictographic}[\p{Emoji_Modifier}\ufe0f]*(?:\u200d(?=\p{Extended_Pictographic}))?)|[\p{Cc}\p{Default_Ignorable_Code_Point}\u2800\ufff9-\ufffb]/gu

/** A name as everybody sees it, on one line, so that it can be read and typed again. "" when nothing can be seen. */
export function cleanName(input: string): string {
  return input
    .normalize("NFC")
    .replace(/[\t-\r\u0085\u2028\u2029]/g, " ")
    .replace(UNSEEN, (_char, emoji?: string) => emoji ?? "")
    .replace(/\s+/g, " ")
    .trim()
}

/** Text of several lines, without what draws nothing or turns the text around. "" when nothing can be seen. */
export function cleanText(input: string): string {
  return input
    .normalize("NFC")
    .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, "\n")
    .replace(UNSEEN, (char: string, emoji?: string) => emoji ?? (/[\n\t]/.test(char) ? char : ""))
    .trim()
}

/** Every name of a first part (as `normalizeText`), in both languages → all of them. */
const NAMES_OF_FIRST_PARTS: ReadonlyMap<string, string[]> = new Map(
  DEFAULT_PARTS.en.flatMap((en, i) => {
    const names = [en, DEFAULT_PARTS.vi[i], FORMER_PART_NAMES[en] ?? []].flat().map(normalizeText)
    return names.map((name): [string, string[]] => [name, names])
  }),
)

const allNamesOf = (part: string): string[] => {
  const name = normalizeText(part)
  return NAMES_OF_FIRST_PARTS.get(name) ?? [name]
}

/**
 * Someone who lists "Guitar" can play "Electric guitar", and "Vocals" fits "Backing vocals". Accents and capitals do not
 * matter, nor the language: "Hát chính" fits "Hát bè" as well.
 */
export function canPlayPart(capabilities: string[], part: string): boolean {
  const targets = allNamesOf(part)
  return capabilities.some((capability) =>
    allNamesOf(capability).some((known) => known !== "" && targets.some((target) => target.includes(known))),
  )
}

/** Stored in SpaceSong.dedupeKey; UNIQUE(spaceId, dedupeKey) makes duplicate proposals race-safe. */
export function songDedupeKey(title: string, artist: string): string {
  return `${normalizeText(title)}|${normalizeText(artist)}`
}

export function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()
}

/* ------------------------------------------------------------------------- */
/* Lineup (Space.lineup JSON: ordered sections, each with ordered songIds)    */
/* ------------------------------------------------------------------------- */

export function cloneLineup(lineup: LineupSection[]): LineupSection[] {
  return lineup.map((s) => ({ id: s.id, name: s.name, songIds: [...s.songIds] }))
}

export function lineupSongIds(lineup: LineupSection[]): string[] {
  return lineup.flatMap((s) => s.songIds)
}

export function isFinalized(lineup: LineupSection[], songId: string): boolean {
  return lineup.some((s) => s.songIds.includes(songId))
}

export function findSongLocation(
  lineup: LineupSection[],
  songId: string,
): { sectionId: string; sectionIndex: number; index: number } | null {
  for (let sectionIndex = 0; sectionIndex < lineup.length; sectionIndex++) {
    const index = lineup[sectionIndex].songIds.indexOf(songId)
    if (index !== -1) return { sectionId: lineup[sectionIndex].id, sectionIndex, index }
  }
  return null
}

/** Counted for a song whose length nobody has filled in, so a running clock still helps. */
export const ASSUMED_SONG_SEC = 240

/** Running-order numbers (1-based) for every lineup song: section order, then position. */
export function lineupNumbers(lineup: LineupSection[]): Record<string, number> {
  const numbers: Record<string, number> = {}
  let n = 0
  for (const section of lineup) for (const id of section.songIds) numbers[id] = ++n
  return numbers
}

function sectionIndexOrThrow(lineup: LineupSection[], sectionId: string): number {
  const i = lineup.findIndex((s) => s.id === sectionId)
  if (i === -1) throw new LogicError("section/not-found", because("section/gone"))
  return i
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Finalize: insert a song that is not yet in the lineup. index omitted = append. */
export function insertSong(
  lineup: LineupSection[],
  songId: string,
  sectionId: string,
  index?: number,
): LineupSection[] {
  if (isFinalized(lineup, songId)) throw new LogicError("song/already-finalized", because("song/in-lineup"))
  const next = cloneLineup(lineup)
  const target = next[sectionIndexOrThrow(next, sectionId)]
  const at = index === undefined ? target.songIds.length : clamp(index, 0, target.songIds.length)
  target.songIds.splice(at, 0, songId)
  return next
}

/** Unfinalize / delete: remove the song wherever it is. Returns an equal copy when absent. */
export function removeSong(lineup: LineupSection[], songId: string): LineupSection[] {
  return lineup.map((s) => ({ id: s.id, name: s.name, songIds: s.songIds.filter((id) => id !== songId) }))
}

/** Move a lineup song to (sectionId, index). index is applied after removal and clamped. */
export function moveSong(
  lineup: LineupSection[],
  songId: string,
  sectionId: string,
  index: number,
): LineupSection[] {
  if (!isFinalized(lineup, songId)) throw new LogicError("song/not-finalized", because("song/not-in-lineup"))
  sectionIndexOrThrow(lineup, sectionId)
  const next = removeSong(lineup, songId)
  const target = next.find((s) => s.id === sectionId) as LineupSection
  target.songIds.splice(clamp(index, 0, target.songIds.length), 0, songId)
  return next
}

/**
 * Target for the "Earlier" / "Later" buttons. Crosses section boundaries:
 * Earlier on the first song of a section → end of the previous section.
 * Later on the last song of a section → start of the next section.
 * Returns null when the song cannot move further.
 */
export function shiftTarget(
  lineup: LineupSection[],
  songId: string,
  direction: -1 | 1,
): { sectionId: string; index: number } | null {
  const loc = findSongLocation(lineup, songId)
  if (!loc) return null
  const section = lineup[loc.sectionIndex]
  if (direction === -1) {
    if (loc.index > 0) return { sectionId: section.id, index: loc.index - 1 }
    const prev = lineup[loc.sectionIndex - 1]
    return prev ? { sectionId: prev.id, index: prev.songIds.length } : null
  }
  if (loc.index < section.songIds.length - 1) return { sectionId: section.id, index: loc.index + 1 }
  const nextSection = lineup[loc.sectionIndex + 1]
  return nextSection ? { sectionId: nextSection.id, index: 0 } : null
}

export function addSection(lineup: LineupSection[], id: string, name: string): LineupSection[] {
  const clean = name.trim()
  if (lineup.some((s) => sameName(s.name, clean)))
    throw new LogicError("section/duplicate-name", because("section/same-name", { name: clean }))
  return [...cloneLineup(lineup), { id, name: clean, songIds: [] }]
}

export function renameSection(lineup: LineupSection[], sectionId: string, name: string): LineupSection[] {
  const clean = name.trim()
  const i = sectionIndexOrThrow(lineup, sectionId)
  if (lineup.some((s, j) => j !== i && sameName(s.name, clean)))
    throw new LogicError("section/duplicate-name", because("section/same-name", { name: clean }))
  const next = cloneLineup(lineup)
  next[i].name = clean
  return next
}

export function moveSection(lineup: LineupSection[], sectionId: string, index: number): LineupSection[] {
  const i = sectionIndexOrThrow(lineup, sectionId)
  const next = cloneLineup(lineup)
  const [section] = next.splice(i, 1)
  next.splice(clamp(index, 0, next.length), 0, section)
  return next
}

export function deleteSection(lineup: LineupSection[], sectionId: string): LineupSection[] {
  const i = sectionIndexOrThrow(lineup, sectionId)
  const count = lineup[i].songIds.length
  if (count > 0)
    throw new LogicError(
      "section/not-empty",
      because("section/not-empty", { name: lineup[i].name, count }),
    )
  return cloneLineup(lineup).filter((s) => s.id !== sectionId)
}

/** Removes ids that no longer exist as songs (defensive repair when reading). */
export function pruneLineup(lineup: LineupSection[], existingSongIds: Set<string>): LineupSection[] {
  const seen = new Set<string>()
  return lineup.map((s) => ({
    id: s.id,
    name: s.name,
    songIds: s.songIds.filter((id) => {
      if (!existingSongIds.has(id) || seen.has(id)) return false
      seen.add(id)
      return true
    }),
  }))
}

/* ------------------------------------------------------------------------- */
/* Parts and called people                                                    */
/* ------------------------------------------------------------------------- */

/** Takes somebody off the parts of a song, or off the stretches of its recording. */
export function stripMemberFromParts<T extends Pick<SongPart, "memberIds">>(
  parts: T[],
  memberId: string,
): { parts: T[]; changed: boolean } {
  let changed = false
  const next = parts.map((p) => {
    if (!p.memberIds.includes(memberId)) return p
    changed = true
    return { ...p, memberIds: p.memberIds.filter((id) => id !== memberId) }
  })
  return { parts: next, changed }
}

export function partsOfMember(parts: SongPart[], memberId: string): string[] {
  return parts.filter((p) => p.memberIds.includes(memberId)).map((p) => p.name)
}

const nameKey = (name: string) => name.trim().toLocaleLowerCase()

/** Old name (as `nameKey`) → new name. */
export type PartNames = ReadonlyMap<string, string>

/** Every name that one of the first parts has or had in a language. */
const namesOfPart = (name: string): string[] => [name, FORMER_PART_NAMES[name] ?? []].flat()

/**
 * What the first parts of a club are called in `to`, if they still have the name of the other language. No other name is
 * ever touched. A name that the club's list has already stays as the club spells it. `only`: just these, and called what
 * they were called before.
 */
export function partNames(
  to: Language,
  clubParts: readonly string[],
  only?: readonly { from: string; to: string }[],
): PartNames {
  const old = DEFAULT_PARTS[to === "vi" ? "en" : "vi"]
  return new Map(
    old.flatMap((name, i): [string, string][] => {
      const next = DEFAULT_PARTS[to][i]
      return namesOfPart(name).flatMap((from): [string, string][] => {
        const wanted = only?.find((o) => sameName(o.from, from))
        if (sameName(from, next) || (only && !wanted)) return []
        const possible = wanted
          ? namesOfPart(next).filter((n) => sameName(n, wanted.to))
          : namesOfPart(next)
        const inList = possible.flatMap((n) => clubParts.find((p) => sameName(p, n)) ?? [])
        return [[nameKey(from), inList[0] ?? possible[0] ?? next]]
      })
    }),
  )
}

export const hasOldName = (names: PartNames, name: string): boolean => names.has(nameKey(name))

/** For the club's list and for what somebody can play. Whoever has both names has one of them afterwards. */
export function renameParts(list: string[], names: PartNames): string[] {
  if (!list.some((name) => hasOldName(names, name))) return list
  const renamed = list.map((name) => names.get(nameKey(name)) ?? name)
  return renamed.filter((name, i) => renamed.findIndex((other) => sameName(other, name)) === i)
}

/**
 * For the parts of one song. If it has the part under both names, the people of the old one join the new one, each once.
 * Whoever finds no room there keeps their own part. Two parts that had the same name before stay two.
 */
export function renameSongParts(parts: SongPart[], names: PartNames): SongPart[] {
  if (!parts.some((part) => hasOldName(names, part.name))) return parts
  const next = parts.map((part) => ({ ...part, memberIds: [...part.memberIds] }))
  const standing = next.filter((part) => !hasOldName(names, part.name))
  return next.filter((part) => {
    const name = names.get(nameKey(part.name))
    if (name === undefined) return true
    part.name = name
    const twin = standing.find((other) => sameName(other.name, name))
    if (!twin) return true
    const joining = part.memberIds.filter((id) => !twin.memberIds.includes(id))
    const room = LIMITS.membersPerPart - twin.memberIds.length
    twin.memberIds.push(...joining.slice(0, room))
    part.memberIds = joining.slice(room)
    return part.memberIds.length > 0
  })
}

/** fullCast → every space member; otherwise the union of people on the parts of the listed songs. Sorted. */
export function calledMemberIds(
  rehearsal: { fullCast: boolean; songIds: string[] },
  partsBySongId: Record<string, SongPart[] | undefined>,
  spaceMemberIds: string[],
): string[] {
  if (rehearsal.fullCast) return [...new Set(spaceMemberIds)].sort()
  const ids = new Set<string>()
  for (const songId of rehearsal.songIds) for (const part of partsBySongId[songId] ?? []) for (const m of part.memberIds) ids.add(m)
  return [...ids].sort()
}

/** What is rehearsed: with the whole show every song of the setlist, also one that comes in later. */
export const rehearsedSongIds = (
  rehearsal: { fullCast: boolean; songIds: string[] },
  lineupIds: string[],
): string[] => (rehearsal.fullCast ? lineupIds : rehearsal.songIds)

/** Everyone on at least one part of the song, each once, in part order. */
export function peopleOnSong(parts: SongPart[]): string[] {
  return [...new Set(parts.flatMap((p) => p.memberIds))]
}

export interface ReadinessCount {
  ready: number
  nearly: number
  learning: number
  /** On a part but has not said anything yet. */
  unknown: number
  total: number
}

/** How ready the people on a song say they are. Answers of people no longer on the song are ignored. */
export function countReadiness(song: {
  parts: SongPart[]
  takes: Pick<SongTakeDto, "memberId" | "readiness">[]
}): ReadinessCount {
  const people = peopleOnSong(song.parts)
  const count: ReadinessCount = { ready: 0, nearly: 0, learning: 0, unknown: 0, total: people.length }
  for (const id of people) count[song.takes.find((t) => t.memberId === id)?.readiness ?? "unknown"]++
  return count
}

/* What a show still needs. The show's own list and the club admins' overview count with these same rules. */

/** Nobody has said which parts there are, or a part has nobody on it. */
export function needsPeople(parts: SongPart[]): boolean {
  return parts.length === 0 || parts.some((p) => p.memberIds.length === 0)
}

/** People cannot practise it properly without both. */
export function lacksKeyOrRecording(song: { recordingUrl: string | null; tone: string | null }): boolean {
  return !song.recordingUrl || !song.tone
}

const nameOrder = new Intl.Collator("vi", { sensitivity: "base" })
export const byName = (a: { name: string }, b: { name: string }) => nameOrder.compare(a.name, b.name)

/** What still has to happen before a show, for lineup songs only: songs in running order, people by name. */
export function showNeeds<
  S extends { id: string; recordingUrl: string | null; tone: string | null; parts: SongPart[] },
  P extends { memberId: string; name: string },
>(show: {
  lineup: LineupSection[]
  songs: S[]
  /** People in the show. */
  members: P[]
  /** Also those whose time is being chosen, with the end of the last time that is possible. */
  rehearsals: { endsAt: string | Date; fullCast: boolean; songIds: string[] }[]
  /** Who marked any free time for the next FREE_DAYS_AHEAD days. null = not known yet, so nobody is named. */
  withFreeTime: ReadonlySet<string> | null
  now: number
}): { needPeople: S[]; incomplete: S[]; notRehearsed: S[]; noFreeTime: P[] } {
  const { withFreeTime } = show
  const songById = new Map(show.songs.map((s) => [s.id, s]))
  const lineupIds = lineupSongIds(show.lineup)
  const lineup = lineupIds.flatMap((id) => songById.get(id) ?? [])
  const onSongs = new Set(lineup.flatMap((s) => peopleOnSong(s.parts)))
  const planned = new Set(
    show.rehearsals
      .filter((r) => new Date(r.endsAt).getTime() > show.now)
      .flatMap((r) => rehearsedSongIds(r, lineupIds)),
  )
  return {
    needPeople: lineup.filter((s) => needsPeople(s.parts)),
    incomplete: lineup.filter(lacksKeyOrRecording),
    notRehearsed: lineup.filter((s) => !planned.has(s.id)),
    noFreeTime: withFreeTime
      ? show.members.filter((m) => onSongs.has(m.memberId) && !withFreeTime.has(m.memberId)).sort(byName)
      : [],
  }
}

/**
 * Every part name that these songs use, once: capitals and accents do not make two. In the club's order and spelling, then
 * the others from A to Z.
 */
export function distinctParts(songs: { parts: Pick<SongPart, "name">[] }[], clubParts: readonly string[]): string[] {
  const inClub = new Map<string, { name: string; index: number }>()
  clubParts.forEach((name, index) => {
    const key = normalizeText(name)
    if (key && !inClub.has(key)) inClub.set(key, { name: name.trim(), index })
  })
  const used = new Map<string, string>()
  for (const part of songs.flatMap((song) => song.parts)) {
    const key = normalizeText(part.name)
    if (key && !used.has(key)) used.set(key, part.name.trim())
  }
  const known = [...used.keys()].flatMap((key) => inClub.get(key) ?? []).sort((a, b) => a.index - b.index)
  const others = [...used].filter(([key]) => !inClub.has(key)).map(([, name]) => ({ name }))
  return [...known, ...others.sort(byName)].map(({ name }) => name)
}

const VOICE_WORDS = /\b(vocal|vocals|voice|singer|rap|rapper|hat|ca si|giong)\b/

/** True for parts that use the voice, in English or Vietnamese ("Backing vocal", "Hát bè", "Ca sĩ"). */
export function isVoicePart(name: string): boolean {
  return VOICE_WORDS.test(normalizeText(name))
}

const INSTRUMENT_WORDS =
  /\b(guitar|ghi ta|ghita|bass|piano|keyboard|keyboards|keys|organ|synth|trong|drum|drums|cajon|violin|viola|cello|sao|flute|ken|sax|saxophone|trumpet|harmonica|ukulele|hi hat|dem hat)\b/
/** Without accents "đàn" is "dàn", and "Dàn hợp xướng" is a choir. */
const DAN = /(?<!\p{L})đàn(?!\p{L})/iu
const BODY_WORDS = /\b(beatbox|mc|hop xuong|hoa am|choir|chorus|harmony|harmonies|mua|vu dao|dance|dancer|nhay)\b/

/**
 * Somebody has to bring something for this part. "Guitar đệm hát" is a guitar although it has a word for the voice in it. A
 * name that nobody knows counts as an instrument: a wrong thing on the list can be taken off, a missing one is not noticed.
 */
export function needsInstrument(part: string): boolean {
  const words = normalizeText(part)
  if (INSTRUMENT_WORDS.test(words) || DAN.test(part.normalize("NFC"))) return true
  return !isVoicePart(part) && !BODY_WORDS.test(words)
}

/**
 * People who sing `min` or more songs in a row across the whole running order. A hint for the
 * coordinator (voices need a rest), never a rule. Longest run first.
 */
export function longVoiceRuns(
  lineup: LineupSection[],
  partsBySongId: Record<string, SongPart[] | undefined>,
  min = 3,
): { memberId: string; songIds: string[] }[] {
  const runs: { memberId: string; songIds: string[] }[] = []
  let open = new Map<string, string[]>()
  const close = (songIds: string[], memberId: string) => {
    if (songIds.length >= min) runs.push({ memberId, songIds })
  }
  for (const songId of lineupSongIds(lineup)) {
    const singers = peopleOnSong((partsBySongId[songId] ?? []).filter((p) => isVoicePart(p.name)))
    const next = new Map(singers.map((id) => [id, [...(open.get(id) ?? []), songId]]))
    open.forEach((ids, memberId) => {
      if (!next.has(memberId)) close(ids, memberId)
    })
    open = next
  }
  open.forEach(close)
  return runs.sort((a, b) => b.songIds.length - a.songIds.length)
}

/** Neighbours in the running order that share the same starting key, `min` or more in a row. */
export function sameKeyRuns(songs: { id: string; tone: string | null }[], min = 3): { tone: string; songIds: string[] }[] {
  const runs: { tone: string; songIds: string[] }[] = []
  for (const song of songs) {
    const last = runs[runs.length - 1]
    if (song.tone !== null && last?.tone === song.tone) last.songIds.push(song.id)
    else runs.push({ tone: song.tone ?? "", songIds: [song.id] })
  }
  return runs.filter((r) => r.tone !== "" && r.songIds.length >= min)
}

/** How a bar is counted: 6/8 is two beats of three clicks each. Nobody said = count to four. */
export function rhythmOf(meter: Meter | null): { beats: number; clicksPerBeat: number } {
  const [top, bottom] = (meter ?? "4/4").split("/").map(Number)
  return bottom === 8 ? { beats: top / 3, clicksPerBeat: 3 } : { beats: top, clicksPerBeat: 1 }
}

/** "92 BPM, 6/8" for messages and other plain text; "" when neither is known. */
export function tempoText(song: { tempo: number | null; meter: Meter | null }): string {
  return [song.tempo !== null && `${song.tempo} BPM`, song.meter].filter(Boolean).join(", ")
}

/* ------------------------------------------------------------------------- */
/* Who is needed when, inside one rehearsal                                   */
/* ------------------------------------------------------------------------- */

/**
 * Rough time window per person: the block is split evenly over the songs in run order, and a person
 * is needed from their first song to their last. Whole-cast rehearsals need everyone all the time.
 */
export function callWindows(
  rehearsal: { start: number; end: number; fullCast: boolean; songIds: string[]; calledMemberIds: string[] },
  partsBySongId: Record<string, SongPart[] | undefined>,
): Record<string, Interval> {
  const { start, end, songIds } = rehearsal
  const windows: Record<string, Interval> = {}
  if (rehearsal.fullCast || songIds.length === 0) {
    for (const id of rehearsal.calledMemberIds) windows[id] = { start, end }
    return windows
  }
  const slot = (end - start) / songIds.length
  songIds.forEach((songId, i) => {
    for (const id of peopleOnSong(partsBySongId[songId] ?? [])) {
      windows[id] ??= { start: start + i * slot, end }
      windows[id].end = start + (i + 1) * slot
    }
  })
  return windows
}

/** Songs people spend sitting between their first and last song, summed over everyone. */
function waitingSlots(order: string[], people: Map<string, string[]>): number {
  const span = new Map<string, { first: number; last: number; count: number }>()
  order.forEach((songId, i) => {
    for (const id of people.get(songId) ?? []) {
      const s = span.get(id)
      if (s) {
        s.last = i
        s.count++
      } else span.set(id, { first: i, last: i, count: 1 })
    }
  })
  return [...span.values()].reduce((sum, s) => sum + s.last - s.first + 1 - s.count, 0)
}

/**
 * A run order with less waiting: repeatedly moves one song to the place that saves the most, starting
 * from the given order. Returns the same order when nothing helps, so pressing it twice is harmless.
 */
export function orderForLessWaiting(
  songIds: string[],
  partsBySongId: Record<string, SongPart[] | undefined>,
): { songIds: string[]; saved: number } {
  const people = new Map(songIds.map((id) => [id, peopleOnSong(partsBySongId[id] ?? [])]))
  const before = waitingSlots(songIds, people)
  let best = songIds
  let bestCost = before
  for (let improved = true; improved; ) {
    improved = false
    for (let from = 0; from < best.length; from++) {
      for (let to = 0; to < best.length; to++) {
        if (to === from) continue
        const next = [...best]
        next.splice(to, 0, ...next.splice(from, 1))
        const cost = waitingSlots(next, people)
        if (cost < bestCost) {
          best = next
          bestCost = cost
          improved = true
        }
      }
    }
  }
  return { songIds: best, saved: before - bestCost }
}

/* ------------------------------------------------------------------------- */
/* What to bring to a show                                                    */
/* ------------------------------------------------------------------------- */

/** Stored in GearItem.key, UNIQUE per show. Accents count: "Dây đàn" are strings and "Dây dẫn" is a cable. */
export const gearKey = (name: string): string => cleanName(name).toLowerCase()

/**
 * Somebody still has to bring it: nobody is on it, or one of them has said no for the day of the show as it is now. What is
 * here, or was at the venue all along, is settled.
 */
export const gearIsOpen = (thing: {
  atVenue: boolean
  isHere: boolean
  bringers: { answer?: GearAnswer | null }[]
}): boolean =>
  !thing.isHere && !thing.atVenue && (thing.bringers.length === 0 || thing.bringers.some((b) => b.answer === "no"))

/**
 * The day everything has to be there, "2027-01-12" in club time: that of the bring-by time, else the day of the show. `bringBy`
 * as GearDto has it: null when it was meant for another day of the show.
 */
export const bringDay = (show: { bringBy: string | Date | null; eventAt: string | Date }, timeZone: string): string =>
  zonedParts(new Date(show.bringBy ?? show.eventAt), timeZone).ymd

/* ------------------------------------------------------------------------- */
/* Covers                                                                     */
/* ------------------------------------------------------------------------- */

/** FNV-1a. Small, stable across platforms, good enough to spread covers. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (const char of text) h = Math.imul(h ^ (char.codePointAt(0) as number), 0x01000193)
  return h >>> 0
}

/** The cover a name gets when nobody chose one. Same text → same cover, in every show. */
export function coverFor(seed: string): Cover {
  const h = hash(seed)
  return { ink: INKS[h % INKS.length], motif: MOTIFS[Math.floor(h / INKS.length) % MOTIFS.length] }
}

/** Cover of a new show: the ink the other shows use least, so shows are told apart by colour. */
export function coverForShow(name: string, others: Cover[]): Cover {
  const uses = (ink: Cover["ink"]) => others.filter((c) => c.ink === ink).length
  return { ink: INKS.reduce((best, ink) => (uses(ink) < uses(best) ? ink : best)), motif: coverFor(name).motif }
}

/* ------------------------------------------------------------------------- */
/* Time in the club timezone (Intl only, no libraries)                        */
/* ------------------------------------------------------------------------- */

export const MINUTE = 60_000
export const HOUR = 3_600_000
export const DAY = 86_400_000

const formatterCache = new Map<string, Intl.DateTimeFormat>()
function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    })
    formatterCache.set(timeZone, f)
  }
  return f
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export interface ZonedParts {
  /** "YYYY-MM-DD" in the zone. */
  ymd: string
  /** "HH:mm" (24 h) in the zone. */
  hm: string
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number
  /** Minutes since local midnight. */
  minutes: number
}

export function zonedParts(instant: Date | number, timeZone: string): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(new Date(instant))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ""
  const hour = get("hour") === "24" ? "00" : get("hour")
  const minute = get("minute")
  return {
    ymd: `${get("year")}-${get("month")}-${get("day")}`,
    hm: `${hour}:${minute}`,
    weekday: WEEKDAYS.indexOf(get("weekday")),
    minutes: Number(hour) * 60 + Number(minute),
  }
}

/** Offset of the zone from UTC at that instant, in minutes (Asia/Ho_Chi_Minh → 420). */
export function zoneOffsetMinutes(instant: Date | number, timeZone: string): number {
  const ms = new Date(instant).getTime()
  const parts = partsFormatter(timeZone).formatToParts(new Date(ms))
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  const hour = get("hour") === 24 ? 0 : get("hour")
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), hour, get("minute"), get("second"))
  return Math.round((asUtc - (ms - (ms % 1000))) / MINUTE)
}

/** Wall-clock date + time in the zone → instant. "2026-12-03", "19:00", "Asia/Ho_Chi_Minh" → 2026-12-03T12:00:00Z. */
export function zonedToInstant(ymd: string, hm: string, timeZone: string): Date {
  const [y, m, d] = ymd.split("-").map(Number)
  const [h, mi] = hm.split(":").map(Number)
  const guess = Date.UTC(y, m - 1, d, h, mi)
  const first = guess - zoneOffsetMinutes(guess, timeZone) * MINUTE
  const second = guess - zoneOffsetMinutes(first, timeZone) * MINUTE
  return new Date(second)
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export function todayYmd(timeZone: string, now: number = Date.now()): string {
  return zonedParts(now, timeZone).ymd
}

/* ------------------------------------------------------------------------- */
/* Intervals and availability                                                 */
/* ------------------------------------------------------------------------- */

/** Half-open [start, end) in epoch ms. */
export interface Interval {
  start: number
  end: number
}

export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end

/** Sort and merge overlapping or touching intervals. */
export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = [...list].sort((a, b) => a.start - b.start || a.end - b.end)
  const out: Interval[] = []
  for (const cur of sorted) {
    const last = out[out.length - 1]
    if (last && cur.start <= last.end) last.end = Math.max(last.end, cur.end)
    else out.push({ start: cur.start, end: cur.end })
  }
  return out
}

/** What `list` has and `gone` has not, sorted and merged. */
export function subtractIntervals(list: Interval[], gone: Interval[]): Interval[] {
  let left = mergeIntervals(list)
  for (const g of mergeIntervals(gone))
    left = left.flatMap((i) =>
      overlaps(i, g) ? [{ start: i.start, end: g.start }, { start: g.end, end: i.end }].filter((piece) => piece.end > piece.start) : [i]
    )
  return left
}

/** True when the union of slots fully covers [start, end). */
export function coversRange(slots: Interval[], start: number, end: number): boolean {
  let cursor = start
  for (const s of mergeIntervals(slots)) {
    if (s.start > cursor) return false
    if (s.end > cursor) cursor = s.end
    if (cursor >= end) return true
  }
  return cursor >= end
}

/** One change of somebody's free time: `remove` first, then `add`. An hour that is named in both is free afterwards. */
export interface FreeTimeChange {
  add: Interval[]
  remove: Interval[]
}

/** The blocks after a change, joined where they touch. The same change twice gives the same blocks. */
export const applyChange = (blocks: Interval[], { add, remove }: FreeTimeChange): Interval[] =>
  mergeIntervals([...subtractIntervals(blocks, remove), ...add])

/** Two changes as one. It names every hour that one of them names. */
export const joinChanges = (first: FreeTimeChange, then: FreeTimeChange): FreeTimeChange => ({
  add: mergeIntervals([...subtractIntervals(first.add, then.remove), ...then.add]),
  remove: mergeIntervals([...subtractIntervals(first.remove, then.add), ...then.remove]),
})

/** What the server deletes and creates so that `blocks` are `next`: only those that differ. */
export function blocksToWrite<B extends Interval>(blocks: B[], next: Interval[]): { gone: B[]; come: Interval[] } {
  const without = <T extends Interval>(list: T[], others: Interval[]) =>
    list.filter((i) => !others.some((o) => o.start === i.start && o.end === i.end))
  return { gone: without(blocks, next), come: without(next, blocks) }
}

/* ------------------------------------------------------------------------- */
/* "Best times" for a rehearsal block                                         */
/* ------------------------------------------------------------------------- */

export interface RankWindowsInput {
  /** Called people and their free-time slots. */
  people: { memberId: string; slots: Interval[] }[]
  /** First day (club tz), usually today. */
  fromYmd: string
  /** Number of days to scan, e.g. 14. */
  days: number
  durationMinutes: number
  timeZone: string
  /** Earliest start in a day, default "00:00". */
  dayStartHm?: string
  /** Latest end in a day, default "24:00". */
  dayEndHm?: string
  /** Candidate start step, default 30. */
  stepMinutes?: number
  /** Existing rehearsals of these people (any show): a busy person counts as missing. */
  busy?: { memberId: string; start: number; end: number }[]
  /** Skip candidates starting before this instant (pass Date.now()). */
  notBefore?: number
  /** Max windows returned, default 8. */
  limit?: number
}

export interface RankedWindow {
  /**
   * Span where exactly `availableIds` are free and exactly `busyIds` are in another rehearsal; end - start >= duration.
   * Book start..start+duration by default.
   */
  start: number
  end: number
  availableIds: string[]
  missingIds: string[]
  /** Subset of missingIds who are missing because of another rehearsal. The rest have marked no free time then. */
  busyIds: string[]
}

/**
 * Ranked list (Google Calendar "suggested times" style): most people first, then fewest in another rehearsal (somebody
 * without marked free time may still come), then longer span, then earliest.
 * Consecutive candidate starts on the same day with the same people free and the same people busy collapse into one span.
 */
export function rankWindows(input: RankWindowsInput): RankedWindow[] {
  const step = (input.stepMinutes ?? 30) * MINUTE
  const duration = input.durationMinutes * MINUTE
  const limit = input.limit ?? 8
  const allIds = input.people.map((p) => p.memberId)
  // Joined once: a day has 48 starts.
  const people = input.people.map(({ memberId, slots }) => ({ memberId, free: mergeIntervals(slots) }))
  const out: RankedWindow[] = []

  for (let d = 0; d < input.days; d++) {
    const ymd = addDaysYmd(input.fromYmd, d)
    const dayStart = zonedToInstant(ymd, input.dayStartHm ?? "00:00", input.timeZone).getTime()
    const dayEnd = zonedToInstant(ymd, input.dayEndHm ?? "24:00", input.timeZone).getTime()
    let current: RankedWindow | null = null
    for (let t = dayStart; t + duration <= dayEnd; t += step) {
      if (input.notBefore !== undefined && t < input.notBefore) continue
      const range = { start: t, end: t + duration }
      const available: string[] = []
      const busyIds: string[] = []
      for (const p of people) {
        const isBusy = (input.busy ?? []).some((b) => b.memberId === p.memberId && overlaps(b, range))
        if (isBusy) busyIds.push(p.memberId)
        else if (p.free.some((f) => f.start <= range.start && f.end >= range.end)) available.push(p.memberId)
      }
      const sameIds = (a: string[], b: string[]) => a.join(",") === b.join(",")
      if (current && sameIds(current.availableIds, available) && sameIds(current.busyIds, busyIds) && t <= current.end) {
        current.end = range.end
        continue
      }
      if (current && current.availableIds.length > 0) out.push(current)
      current = {
        start: range.start,
        end: range.end,
        availableIds: available,
        missingIds: allIds.filter((id) => !available.includes(id)),
        busyIds,
      }
    }
    if (current && current.availableIds.length > 0) out.push(current)
  }

  return out
    .sort(
      (a, b) =>
        b.availableIds.length - a.availableIds.length ||
        a.busyIds.length - b.busyIds.length ||
        b.end - b.start - (a.end - a.start) ||
        a.start - b.start,
    )
    .slice(0, limit)
}

/* ------------------------------------------------------------------------- */
/* Rehearsal warnings (never blocking)                                        */
/* ------------------------------------------------------------------------- */

export interface WarningCandidate {
  /** Omit when creating. */
  id?: string
  spaceId: string
  start: number
  end: number
  location: string
  fullCast: boolean
  songIds: string[]
  calledMemberIds: string[]
}

export interface WarningContext {
  /** Other rehearsals to compare with (any show in the club). The candidate's own id is ignored. */
  others: { id: string; spaceId: string; start: number; end: number; location: string; calledMemberIds: string[] }[]
  /** Free-time slots of the called people. Missing key = no slots. */
  slotsByMember: Record<string, Interval[] | undefined>
  now: number
  /** Space.eventAt in ms. */
  showAt: number
}

export function rehearsalWarnings(c: WarningCandidate, ctx: WarningContext): RehearsalWarning[] {
  const warnings: RehearsalWarning[] = []
  if (c.start < ctx.now) warnings.push({ type: "in-past" })
  if (c.start > ctx.showAt) warnings.push({ type: "after-show" })
  if (!c.fullCast && c.songIds.length === 0) warnings.push({ type: "no-songs" })
  const loc = normalizeText(c.location)
  const others = ctx.others
    .filter((o) => o.id !== c.id && overlaps(o, c))
    .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id))
  for (const o of others) {
    const shared = c.calledMemberIds.filter((m) => o.calledMemberIds.includes(m))
    if (shared.length > 0) warnings.push({ type: "double-booked", memberIds: shared, spaceId: o.spaceId })
    if (loc !== "" && normalizeText(o.location) === loc) warnings.push({ type: "location-busy" })
  }
  const notFree = c.calledMemberIds.filter((m) => !coversRange(ctx.slotsByMember[m] ?? [], c.start, c.end))
  if (notFree.length > 0) warnings.push({ type: "not-free", memberIds: notFree })
  return warnings
}

/** Exact duplicate (double-click / two coordinators): same time, same location, same songs, same cast flag. */
export function isSameRehearsal(
  a: { start: number; end: number; location: string; fullCast: boolean; songIds: string[] },
  b: { start: number; end: number; location: string; fullCast: boolean; songIds: string[] },
): boolean {
  return (
    a.start === b.start &&
    a.end === b.end &&
    a.fullCast === b.fullCast &&
    normalizeText(a.location) === normalizeText(b.location) &&
    [...a.songIds].sort().join(",") === [...b.songIds].sort().join(",")
  )
}

/* ------------------------------------------------------------------------- */
/* Choosing the time of a rehearsal together                                  */
/* ------------------------------------------------------------------------- */

/** Everybody needed has said "yes" or "late" to this time. Not when nobody is needed: then there is nobody it suits. */
export const nobodyMissing = (
  calledMemberIds: string[],
  answers: { memberId: string; reply: RehearsalReply }[],
): boolean =>
  calledMemberIds.length > 0 &&
  calledMemberIds.every((id) => answers.some((a) => a.memberId === id && a.reply !== "no"))

/** It ends on the club day it begins. 24:00 still belongs to that day. */
export const endsSameDay = (startsAt: number, minutes: number, timeZone: string): boolean =>
  zonedParts(startsAt, timeZone).ymd === zonedParts(startsAt + minutes * MINUTE - 1, timeZone).ymd

/**
 * The club day until which people are asked to answer: in POLL_ANSWER_DAYS days, or the day before the times when they are nearer,
 * never before today. One time tomorrow among others that are later does not shorten it. "" when no time is ahead.
 */
export function answerDay(starts: number[], now: number, timeZone: string): string {
  const today = todayYmd(timeZone, now)
  const inTime = addDaysYmd(today, POLL_ANSWER_DAYS)
  const days = starts
    .filter((start) => start > now)
    .map((start) => zonedParts(start, timeZone).ymd)
    .sort()
  if (days.length === 0) return ""
  const dayBefore = addDaysYmd(days.find((day) => day >= inTime) ?? days[0], -1)
  if (dayBefore < today) return today
  return dayBefore < inTime ? dayBefore : inTime
}

/** Why whoever runs it should set a time now. */
export type DueReason = "nobody-missing" | "all-answered" | "day-over" | "first-is-near"

/** The first reason that holds, over the times still ahead. null: it can wait for more answers. */
export function whyDue(
  poll: {
    times: { startsAt: string; nobodyMissing: boolean }[]
    /** How many people are needed, and how many of them have answered none of the times. */
    called: number
    waiting: number
    answerBy: string
  },
  now: number,
  timeZone: string,
): DueReason | null {
  const ahead = poll.times.filter((time) => Date.parse(time.startsAt) > now)
  if (ahead.length === 0) return null
  if (ahead.some((time) => time.nobodyMissing)) return "nobody-missing"
  if (poll.called > 0 && poll.waiting === 0) return "all-answered"
  const today = todayYmd(timeZone, now)
  if (today > poll.answerBy) return "day-over"
  const first = zonedParts(Math.min(...ahead.map((time) => Date.parse(time.startsAt))), timeZone).ymd
  return today === poll.answerBy && first <= addDaysYmd(today, 1) ? "first-is-near" : null
}

/** Show is "past" once its event day (club tz) is over; "this-week" within 7 days. */
export function showPhase(eventAt: number, now: number, timeZone: string): "upcoming" | "this-week" | "past" {
  const eventDay = zonedParts(eventAt, timeZone).ymd
  const today = todayYmd(timeZone, now)
  if (eventDay < today) return "past"
  return eventDay <= addDaysYmd(today, 7) ? "this-week" : "upcoming"
}

/**
 * How long after its beginning an admin of a show keeps every right. After that some are with club admins alone: the free
 * time of its people, inviting, the club's member list, news about who joins, and a new date that would bring them back.
 */
export const SHOW_ADMIN_GRACE = DAY
export const isOverForAdmins = (eventAt: number, now: number): boolean => now >= eventAt + SHOW_ADMIN_GRACE

/** The day a picture belongs to, club tz: it ends at six in the morning, so what is taken after a show is on its day. */
export const pictureDay = (at: Date | number, timeZone: string): string =>
  zonedParts(Number(at) - 6 * HOUR, timeZone).ymd

/** A rehearsal that calls the reader, or (without an end) the evening itself. */
export interface PictureEvent {
  spaceId: string
  startsAt: number
  endsAt?: number
}

/**
 * The show whose pictures Home offers. Now: from one hour before a rehearsal until one hour after it, and on the day of a
 * show, from six to six. If several are on, the one that begins nearest to now. Otherwise the last one of today or
 * yesterday: whoever comes home, or gets up the next day, still finds what is new.
 */
export function picturesOnHome(events: PictureEvent[], now: number, timeZone: string): { spaceId: string; isNow: boolean } | null {
  const day = (at: number) => pictureDay(at, timeZone)
  const near = (e: PictureEvent) => Math.abs(e.startsAt - now)
  const isOn = ({ startsAt, endsAt }: PictureEvent) =>
    endsAt === undefined ? day(startsAt) === day(now) : startsAt - HOUR <= now && now <= endsAt + HOUR
  const on = events.filter(isOn).sort((a, b) => near(a) - near(b))[0]
  if (on) return { spaceId: on.spaceId, isNow: true }
  const last = events
    .filter((e) => e.startsAt <= now && day(e.startsAt) >= day(now - DAY))
    .sort((a, b) => b.startsAt - a.startsAt)[0]
  return last ? { spaceId: last.spaceId, isNow: false } : null
}

/** "Hội trường A" and "Hội trường A, tầng 2" are one place, "Hội trường A2" is another. */
export function isSamePlace(a: string, b: string): boolean {
  const [x, y] = [normalizeText(a), normalizeText(b)]
  return x !== "" && y !== "" && (`${x} `.startsWith(`${y} `) || `${y} `.startsWith(`${x} `))
}
