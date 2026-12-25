import { Logger } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client';
import { coverSchema } from '../contracts/api';
import type {
  ClubEventDto,
  Cover,
  DriveRef,
  LineupSection,
  SongCue,
  SongPart,
  SortLeftOutDto,
  WriterDto,
} from '../contracts/api';
import { coverFor } from '../contracts/logic';
import type { Interval } from '../contracts/logic';

const log = new Logger('JsonColumns');

const lineupSchema = z.array(
  z.object({ id: z.string(), name: z.string(), songIds: z.array(z.string()) }),
);
const partsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    memberIds: z.array(z.string()),
  }),
);
const cuesSchema = z.array(
  z.object({
    id: z.string(),
    label: z.string(),
    atSec: z.number(),
    // Stored before people could be on a stretch: nobody.
    memberIds: z.array(z.string()).default([]),
  }),
);
const stringsSchema = z.array(z.string());
const writersSchema = z.array(
  z.object({ memberId: z.string().nullable(), name: z.string() }),
);
const intervalsSchema = z.array(
  z.object({ start: z.number(), end: z.number() }),
);
const driveRefsSchema = z.array(
  z.object({ driveId: z.string(), resourceKey: z.string().nullable() }),
);
const leftOutSchema = z.object({
  videos: z.number(),
  raw: z.number(),
  doubles: z.number(),
  unreadable: z.number(),
  closedFolders: z.number(),
  more: z.enum(['pictures', 'folders']).nullable(),
});
const previousSchema = z
  .object({ startsAt: z.string(), endsAt: z.string(), location: z.string() })
  .nullable();

const changesSchema = z.array(
  z.object({
    field: z.enum(['name', 'date', 'venue']),
    before: z.string(),
    after: z.string(),
  }),
);

export type RehearsalPrevious = z.infer<typeof previousSchema>;

/** Invalid stored Json is logged and replaced by the empty value; reads never throw. */
function parseOr<T>(
  schema: z.ZodType<T>,
  value: unknown,
  fallback: T,
  label: string,
): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  log.warn(`Invalid stored ${label}; using the empty value`);
  return fallback;
}

export const parseLineup = (value: unknown): LineupSection[] =>
  parseOr(lineupSchema, value, [], 'lineup');
export const parseParts = (value: unknown): SongPart[] =>
  parseOr(partsSchema, value, [], 'parts');
export const parseCues = (value: unknown): SongCue[] =>
  parseOr(cuesSchema, value, [], 'cues');
/** A stored cover, or the one its name gets by default. */
export const parseCover = (value: unknown, seed: string): Cover =>
  value === null
    ? coverFor(seed)
    : parseOr(coverSchema, value, coverFor(seed), 'cover');
export const parseStringArray = (value: unknown): string[] =>
  parseOr(stringsSchema, value, [], 'string list');
export const parseWriters = (value: unknown): WriterDto[] =>
  parseOr(writersSchema, value, [], 'writers');
export const parseIntervals = (value: unknown): Interval[] =>
  parseOr(intervalsSchema, value, [], 'intervals');
export const parseDriveRefs = (value: unknown): DriveRef[] =>
  parseOr(driveRefsSchema, value, [], 'pictures');
export const NOTHING_LEFT_OUT: SortLeftOutDto = {
  videos: 0,
  raw: 0,
  doubles: 0,
  unreadable: 0,
  closedFolders: 0,
  more: null,
};
export const parseLeftOut = (value: unknown): SortLeftOutDto =>
  parseOr(leftOutSchema, value, NOTHING_LEFT_OUT, 'numbers of a look');
export const parsePrevious = (value: unknown): RehearsalPrevious =>
  parseOr(previousSchema, value, null, 'previous');
/** Old and new values in the club's history; null when an entry has none. */
export const parseChanges = (value: unknown): ClubEventDto['changes'] =>
  value === null ? [] : parseOr(changesSchema, value, [], 'changes');

/** Prisma does not type Json input; callers pass only values built by contracts/logic.ts or validated DTOs. */
export function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}
