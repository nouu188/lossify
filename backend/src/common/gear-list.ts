import { GEAR_ANSWERS } from '../contracts/api';
import type {
  GearAnswer,
  GearBringerDto,
  GearDto,
  GearThingDto,
  HomeShowDto,
  SongPart,
  WriterDto,
} from '../contracts/api';
import { LIMITS } from '../contracts/constants';
import {
  distinctParts,
  gearIsOpen,
  gearKey,
  hasOldName,
  lineupSongIds,
  needsInstrument,
  normalizeText,
  renameParts,
  showPhase,
  zonedParts,
} from '../contracts/logic';
import type { PartNames } from '../contracts/logic';
import type { Db } from '../database/prisma.service';
import type { GearBringer, GearItem, Space } from '../generated/prisma/client';
import { notFound } from './app-error';
import { parseLineup, parseParts, parseStringArray } from './json-columns';
import { bySpace, toWriter } from './mappers';
import type { ShowViewer } from './mappers';

/*
 * The list of what to bring to a show. Stored is only what somebody decided. Instruments come from the setlist at every read,
 * and what was said for another day or another venue does not count while the show is not there.
 */

export type GearRow = GearItem & { bringers: GearBringer[] };
type GearSpace = Pick<Space, 'eventAt' | 'venue' | 'gearBy' | 'gearByFor'>;

export interface GearShow {
  space: GearSpace;
  /** Those of the setlist, in running order. Ideas do not count. */
  songs: { title: string; parts: SongPart[] }[];
  clubParts: string[];
  /** By age, as loadGear gives them. */
  rows: GearRow[];
  timeZone: string;
  now: number;
}

export interface GearPerson {
  memberId: string;
  answer: GearAnswer | null;
  setBy: WriterDto | null;
}

/** One thing as it is now, with everything that is known about it. */
export interface GearThing extends Omit<GearThingDto, 'bringers'> {
  /** null: nobody has decided anything about it. */
  row: GearRow | null;
  bringers: GearPerson[];
}

export interface GearList {
  /** "2027-01-14", club time: what an answer, a tick and the bring-by time are for. */
  showDay: string;
  isOver: boolean;
  bringBy: Date | null;
  dayChanged: boolean;
  things: GearThing[];
  off: string[];
}

export const showDayOf = (eventAt: Date, timeZone: string): string =>
  zonedParts(eventAt, timeZone).ymd;

/** null as well when it was meant for another day of the show, or the show begins earlier now. */
export const bringByOf = (space: GearSpace, timeZone: string): Date | null =>
  space.gearBy &&
  space.gearByFor === showDayOf(space.eventAt, timeZone) &&
  space.gearBy < space.eventAt
    ? space.gearBy
    : null;

/** What somebody said counts only for the day it was given for. */
export function answerOn(
  showDay: string,
  { answer, answerFor, setById, setByName }: GearBringer,
): Pick<GearPerson, 'answer' | 'setBy'> {
  const now =
    answerFor === showDay && GEAR_ANSWERS.find((known) => known === answer);
  return now
    ? { answer: now, setBy: toWriter(setById, setByName) }
    : { answer: null, setBy: null };
}

export function listOf(show: GearShow): GearList {
  const { space, songs, clubParts, rows, timeZone, now } = show;
  const showDay = showDayOf(space.eventAt, timeZone);
  const isOver = showPhase(space.eventAt.getTime(), now, timeZone) === 'past';

  const instruments = distinctParts(songs, clubParts)
    .filter(needsInstrument)
    .map((name) => ({ name, row: rowOf(rows, name) }));
  const ofSetlist = new Set(instruments.map(({ row }) => row));
  const others = rows.filter((row) => !ofSetlist.has(row));
  const all = [
    ...instruments.map(({ name, row }) =>
      toThing(space, showDay, name, row, usesOf(songs, name)),
    ),
    ...others.map((row) => toThing(space, showDay, row.name, row, null)),
  ];
  const things = all.filter((thing) => isOnList(thing, isOver));
  return {
    showDay,
    isOver,
    bringBy: bringByOf(space, timeZone),
    dayChanged: things.some(({ row }) =>
      row?.bringers.some((b) => b.answer && b.answerFor !== showDay),
    ),
    things,
    off: instruments.filter(({ row }) => row?.isOff).map(({ name }) => name),
  };
}

/** The list for one reader. Who has said no is for the people who run the show, and for the person. */
export function toGearDto(list: GearList, viewer: ShowViewer): GearDto {
  const mayRead = ({ memberId }: GearPerson) =>
    viewer.canManage || memberId === viewer.memberId;
  return {
    bringBy: list.bringBy?.toISOString() ?? null,
    dayChanged: list.dayChanged,
    things: list.things.map((thing) => ({
      name: thing.name,
      setlist: thing.setlist,
      isAdded: thing.isAdded,
      note: thing.note,
      atVenue: thing.atVenue,
      wasAt: thing.wasAt,
      isOpen: thing.isOpen,
      isHere: thing.isHere,
      bringers: thing.bringers
        .filter((person) => mayRead(person) || person.answer !== 'no')
        .map((person): GearBringerDto =>
          mayRead(person) ? person : { memberId: person.memberId },
        ),
    })),
    off: viewer.canManage ? list.off : [],
  };
}

/** Down for something that is not here yet, without an answer. Each once. */
export const silentPeople = ({ things }: GearList): string[] => [
  ...new Set(
    things
      .filter((thing) => !thing.isHere)
      .flatMap((thing) => thing.bringers)
      .filter(({ answer }) => answer === null)
      .map(({ memberId }) => memberId),
  ),
];

/** What nobody would bring without this person. Not what they have refused, or what is here already. */
export const onlyFrom = (
  { things, isOver }: GearList,
  memberId: string,
): string[] =>
  things
    .filter(({ isHere, isAdded, setlist, bringers }) => {
      const bringing = bringers.filter(({ answer }) => answer !== 'no');
      const isAlone =
        bringing.length === 1 && bringing[0].memberId === memberId;
      // Without a person, what no song needs is not on the list any more either.
      return isAlone && !isOver && !isHere && (isAdded || setlist !== null);
    })
    .map(({ name }) => name);

/** By show: the oldest first, and the people of each in the order they were chosen. */
export async function loadGear(
  db: Db,
  spaceIds: string[],
): Promise<Map<string, GearRow[]>> {
  const rows = await db.gearItem.findMany({
    where: { spaceId: { in: spaceIds } },
    include: {
      bringers: { orderBy: [{ createdAt: 'asc' }, { memberId: 'asc' }] },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return bySpace(rows);
}

/** One show as it is now, with its list and everything that is stored about it. */
export interface StoredList {
  space: Space;
  timeZone: string;
  rows: GearRow[];
  list: GearList;
}

export async function loadList(db: Db, spaceId: string): Promise<StoredList> {
  const found = await db.space.findUnique({
    where: { id: spaceId },
    include: {
      workspace: true,
      songs: { select: { id: true, title: true, parts: true } },
    },
  });
  if (!found) throw notFound();
  const { workspace, songs, ...space } = found;
  const songById = new Map(songs.map((song) => [song.id, song]));
  const rows = (await loadGear(db, [spaceId])).get(spaceId) ?? [];
  const list = listOf({
    space,
    songs: lineupSongIds(parseLineup(space.lineup)).flatMap((id) => {
      const song = songById.get(id);
      return song ? [{ title: song.title, parts: parseParts(song.parts) }] : [];
    }),
    clubParts: parseStringArray(workspace.parts),
    rows,
    timeZone: workspace.timezone,
    now: Date.now(),
  });
  return { space, timeZone: workspace.timezone, rows, list };
}

/** What one person is down for in these shows, without the lists around it. By show; one where they bring nothing is missing. */
export async function loadOwnGear(
  db: Db,
  memberId: string,
  spaceIds: string[],
  timeZone: string,
): Promise<Map<string, HomeShowDto['gear']>> {
  const rows = await db.gearBringer.findMany({
    where: { memberId, item: { spaceId: { in: spaceIds } } },
    include: { item: { include: { space: true } } },
    orderBy: [{ item: { createdAt: 'asc' } }, { itemId: 'asc' }],
  });
  const own = new Map<string, HomeShowDto['gear']>();
  for (const { item, ...person } of rows) {
    const { space, name, note, hereOn } = item;
    const showDay = showDayOf(space.eventAt, timeZone);
    if (hereOn === showDay) continue;
    const gear = own.get(space.id) ?? {
      bringBy: bringByOf(space, timeZone)?.toISOString() ?? null,
      things: [],
    };
    gear.things.push({ name, note, ...answerOn(showDay, person) });
    own.set(space.id, gear);
  }
  return own;
}

/** The row of an instrument: the one with its key, else the oldest whose name only has other accents. */
export function rowOf(rows: GearRow[], name: string): GearRow | null {
  const key = gearKey(name);
  const words = normalizeText(name);
  return (
    rows.find((row) => row.key === key) ??
    rows.find((row) => normalizeText(row.name) === words) ??
    null
  );
}

/**
 * What a request is about: a thing as the list spells it, else as it is stored, which is what Home shows, else an instrument
 * that the setlist spells with other accents by now.
 */
export function findThing(
  { things }: GearList,
  name: string,
): GearThing | undefined {
  const key = gearKey(name);
  const words = normalizeText(name);
  return (
    things.find((thing) => gearKey(thing.name) === key) ??
    things.find((thing) => thing.row?.key === key) ??
    things.find((thing) => thing.setlist && normalizeText(thing.name) === words)
  );
}

/**
 * Several rows that are one thing now. People come before "already there", each once and with their answer. A tick was for
 * one of them only, so it goes.
 */
export function joinGear(rows: GearRow[]): GearRow {
  const people = new Map<string, GearBringer>();
  for (const person of rows.flatMap((row) => row.bringers))
    if (!people.get(person.memberId)?.answer)
      people.set(person.memberId, person);
  const place = rows.find((row) => row.atVenue !== null)?.atVenue ?? null;
  return {
    ...rows[0],
    isAdded: rows.some((row) => row.isAdded),
    isOff: rows.every((row) => row.isOff),
    note: rows.find((row) => row.note)?.note ?? '',
    atVenue: people.size > 0 ? null : place,
    hereOn: null,
    bringers: [...people.values()].slice(0, LIMITS.peoplePerThing),
  };
}

/**
 * What to store for one show when its parts get the names of the other language, in this order: two rows that meet become
 * one, and the place of the second has to be free first.
 */
export function renameGear(
  rows: GearRow[],
  names: PartNames,
): { row: GearRow; next: GearRow | null }[] {
  const byKey = new Map<string, GearRow[]>();
  for (const row of rows) {
    const [name] = renameParts([row.name], names);
    const key = gearKey(name);
    byKey.set(key, [...(byKey.get(key) ?? []), { ...row, name, key }]);
  }
  const isOld = new Set(
    rows.filter((row) => hasOldName(names, row.name)).map(({ id }) => id),
  );
  return [...byKey.values()]
    .filter((same) => same.some(({ id }) => isOld.has(id)))
    .flatMap(([first, ...others]) => [
      ...others.map((row) => ({ row, next: null })),
      {
        row: first,
        next: others.length > 0 ? joinGear([first, ...others]) : first,
      },
    ]);
}

function usesOf(
  songs: GearShow['songs'],
  name: string,
): NonNullable<GearThingDto['setlist']> {
  const words = normalizeText(name);
  const uses = songs.flatMap(({ title, parts }) => {
    const same = parts.filter((part) => normalizeText(part.name) === words);
    const players = new Set(same.flatMap((part) => part.memberIds)).size;
    return same.length > 0 ? [{ song: title, players }] : [];
  });
  const most = Math.max(...uses.map(({ players }) => players));
  return {
    songs: uses.length,
    together: most < 2 ? null : uses.find(({ players }) => players === most)!,
  };
}

function toThing(
  space: GearSpace,
  showDay: string,
  name: string,
  row: GearRow | null,
  setlist: GearThingDto['setlist'],
): GearThing {
  const place = row?.atVenue ?? null;
  const isThere =
    place !== null && normalizeText(place) === normalizeText(space.venue);
  const thing = {
    atVenue: isThere,
    isHere: row?.hereOn === showDay,
    bringers: (row?.bringers ?? []).map((b) => ({
      memberId: b.memberId,
      ...answerOn(showDay, b),
    })),
  };
  return {
    ...thing,
    row,
    name,
    setlist,
    isAdded: row?.isAdded ?? false,
    note: row?.note ?? '',
    wasAt: isThere ? null : place || null,
    isOpen: gearIsOpen(thing),
  };
}

/** After the show only what somebody had decided. */
function isOnList(
  { bringers, setlist, isAdded, atVenue, isHere, row }: GearThing,
  isOver: boolean,
): boolean {
  if (isAdded || bringers.some(({ answer }) => answer !== 'no')) return true;
  if (row?.isOff) return false;
  // Also when somebody has said no to it: nobody has to look for another one.
  const isNeeded = setlist !== null;
  if (!isOver) return isNeeded;
  return atVenue || isHere || (isNeeded && bringers.length > 0);
}
