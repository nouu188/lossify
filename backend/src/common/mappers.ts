import type {
  Member,
  Rehearsal,
  RehearsalReply as RehearsalReplyRow,
  SongTake,
  Space,
  SpaceSong,
  User,
  Workspace,
} from '../generated/prisma/client';
import type { Db } from '../database/prisma.service';
import { managesShows, mayInvite, seesMembers } from './access.service';
import {
  ASSUMED_SONG_SEC,
  calledMemberIds,
  lineupSongIds,
} from '../contracts/logic';
import type {
  MemberDto,
  MembershipDto,
  PersonRefDto,
  Meter,
  Readiness,
  RehearsalDto,
  RehearsalReply,
  Role,
  SongDto,
  SongPart,
  SpaceDto,
  SpaceSummaryDto,
  WriterDto,
} from '../contracts/api';
import {
  parseCover,
  parseCues,
  parseLineup,
  parseParts,
  parsePrevious,
  parseStringArray,
} from './json-columns';

export type MemberWithUser = Member & { user: User | null };

/** What toMemberDto needs. */
export const MEMBER_INCLUDE = {
  user: true,
  invitedBy: { include: { user: true } },
} as const;
export type MemberRow = MemberWithUser & { invitedBy: MemberWithUser | null };

export const SONG_INCLUDE = {
  proposedBy: { include: { user: true } },
  updatedBy: { include: { user: true } },
  takes: true,
} as const;

export type SongRow = SpaceSong & {
  proposedBy: MemberWithUser | null;
  updatedBy: MemberWithUser | null;
  takes: SongTake[];
};

export const REHEARSAL_INCLUDE = {
  updatedBy: { include: { user: true } },
  replies: true,
} as const;

/** Lists read only the answers that toRehearsalDto lets this person see. */
export const rehearsalIncludeFor = ({ memberId, canManage }: ShowViewer) => ({
  ...REHEARSAL_INCLUDE,
  replies: canManage || { where: { memberId } },
});

/** Row shape returned with REHEARSAL_INCLUDE. */
export type RehearsalRow = Rehearsal & {
  updatedBy: MemberWithUser | null;
  replies: RehearsalReplyRow[];
};

const iso = (d: Date): string => d.toISOString();
const isoOrNull = (d: Date | null): string | null =>
  d ? d.toISOString() : null;

export function memberName(m: {
  email: string;
  user: { name: string } | null;
}): string {
  return m.user?.name ?? m.email.split('@')[0];
}

export function toMemberDto(
  m: MemberRow,
  { showEmail }: { showEmail: boolean },
): MemberDto {
  return {
    id: m.id,
    name: memberName(m),
    email: showEmail ? m.email : null,
    avatarUrl: m.user?.avatarUrl ?? null,
    role: m.role as Role,
    capabilities: parseStringArray(m.capabilities),
    status: m.userId ? 'active' : 'invited',
    invitedById: showEmail ? m.invitedById : null,
    invitedByName: showEmail && m.invitedBy ? memberName(m.invitedBy) : null,
    joinedAt: isoOrNull(m.joinedAt),
  };
}

export function toPersonRef(m: MemberWithUser | null): PersonRefDto | null {
  return m ? { memberId: m.id, name: memberName(m) } : null;
}

/** Who wrote something in the place of somebody else. null = the person themselves. */
export const toWriter = (
  memberId: string | null,
  name: string | null,
): WriterDto | null => (name === null ? null : { memberId, name });

export function toSongDto(s: SongRow): SongDto {
  return {
    id: s.id,
    spaceId: s.spaceId,
    title: s.title,
    artist: s.artist,
    recordingUrl: s.recordingUrl,
    durationSec: s.durationSec,
    cover: parseCover(s.cover, s.dedupeKey),
    cues: parseCues(s.cues),
    chartUrl: s.chartUrl,
    recordingTone: s.recordingTone,
    tone: s.tone,
    toneChange: s.toneChange,
    tempo: s.tempo,
    meter: s.meter as Meter | null,
    notes: s.notes,
    parts: parseParts(s.parts),
    takes: s.takes.map((t) => ({
      memberId: t.memberId,
      liked: t.liked,
      readiness: t.readiness as Readiness | null,
      tone: t.tone,
    })),
    proposedBy: toPersonRef(s.proposedBy),
    updatedBy: toPersonRef(s.updatedBy),
    version: s.version,
    createdAt: iso(s.createdAt),
    updatedAt: iso(s.updatedAt),
  };
}

/** Who a show's data is read for. */
export interface ShowViewer {
  memberId: string;
  canManage: boolean;
}

/** A note can say why somebody is missing, so people who do not manage the show get only their own answer. */
export function toRehearsalDto(
  r: RehearsalRow,
  partsBySongId: Record<string, SongPart[]>,
  spaceMemberIds: string[],
  viewer: ShowViewer,
  otherTimes: Pick<RehearsalDto, 'again' | 'canSuggestTime'>,
): RehearsalDto {
  const songIds = parseStringArray(r.songIds);
  const called = calledMemberIds(
    { fullCast: r.fullCast, songIds },
    partsBySongId,
    spaceMemberIds,
  );
  const isCalled = new Set(called);
  return {
    id: r.id,
    spaceId: r.spaceId,
    startsAt: iso(r.startsAt),
    endsAt: iso(r.endsAt),
    location: r.location,
    note: r.note,
    fullCast: r.fullCast,
    songIds,
    calledMemberIds: called,
    replies: r.replies
      .filter(
        ({ memberId }) =>
          isCalled.has(memberId) &&
          (viewer.canManage || memberId === viewer.memberId),
      )
      .map((reply) => ({
        memberId: reply.memberId,
        reply: reply.reply as RehearsalReply,
        note: reply.note,
        setBy: toWriter(reply.setById, reply.setByName),
      })),
    previous: parsePrevious(r.previous),
    changedAt: isoOrNull(r.changedAt),
    ...otherTimes,
    updatedBy: toPersonRef(r.updatedBy),
    version: r.version,
    updatedAt: iso(r.updatedAt),
  };
}

export function bySpace<T extends { spaceId: string }>(
  rows: T[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.spaceId);
    if (group) group.push(row);
    else groups.set(row.spaceId, [row]);
  }
  return groups;
}

/** Two queries (space members, song parts) for any number of shows. */
export async function loadSpaceSummaries(
  db: Db,
  spaces: Space[],
  viewer: SummaryViewer,
): Promise<SpaceSummaryDto[]> {
  if (spaces.length === 0) return [];
  const spaceIds = spaces.map((s) => s.id);
  const members = bySpace(
    await db.spaceMember.findMany({
      where: { spaceId: { in: spaceIds } },
      select: { spaceId: true, memberId: true, role: true },
    }),
  );
  const songs = await db.spaceSong.findMany({
    where: { spaceId: { in: spaceIds } },
    select: {
      id: true,
      spaceId: true,
      parts: true,
      durationSec: true,
    },
  });
  const songsOf = bySpace(
    songs.map((s) => ({ ...s, parts: parseParts(s.parts) })),
  );
  return spaces.map((space) =>
    toSpaceSummary(
      space,
      members.get(space.id) ?? [],
      songsOf.get(space.id) ?? [],
      viewer,
    ),
  );
}

interface SummaryViewer {
  memberId: string;
  isWorkspaceAdmin: boolean;
}

/** `members` and `songs` are all of this show, ideas included. */
export function toSpaceSummary(
  space: Space,
  members: { memberId: string; role: string }[],
  songs: { id: string; durationSec: number | null; parts: SongPart[] }[],
  viewer: SummaryViewer,
): SpaceSummaryDto {
  const songById = new Map(songs.map((s) => [s.id, s]));
  const lineupSongs = lineupSongIds(parseLineup(space.lineup)).flatMap(
    (id) => songById.get(id) ?? [],
  );
  const myRole =
    (members.find((m) => m.memberId === viewer.memberId)?.role as
      Role | undefined) ?? null;
  return {
    id: space.id,
    workspaceId: space.workspaceId,
    name: space.name,
    description: space.description,
    eventAt: iso(space.eventAt),
    venue: space.venue,
    cover: parseCover(space.cover, space.name),
    version: space.version,
    memberCount: members.length,
    lineupCount: lineupSongs.length,
    ideaCount: songs.length - lineupSongs.length,
    myRole,
    canManage: viewer.isWorkspaceAdmin || myRole === 'admin',
    mySongCount: lineupSongs.filter((s) =>
      s.parts.some((p) => p.memberIds.includes(viewer.memberId)),
    ).length,
    lineupSeconds: lineupSongs.reduce(
      (n, s) => n + (s.durationSec ?? ASSUMED_SONG_SEC),
      0,
    ),
    lineupEstimated: lineupSongs.some((s) => s.durationSec === null),
  };
}

export function toSpaceDto(summary: SpaceSummaryDto, space: Space): SpaceDto {
  return { ...summary, lineup: parseLineup(space.lineup) };
}

export async function toMembershipDto(
  db: Db,
  m: Member,
  w: Workspace,
): Promise<MembershipDto> {
  return {
    memberId: m.id,
    workspaceId: w.id,
    workspaceName: w.name,
    timezone: w.timezone,
    role: m.role as Role,
    capabilities: parseStringArray(m.capabilities),
    parts: parseStringArray(w.parts),
    partsBy: toWriter(m.partsById, m.partsByName),
    managesShows: await managesShows(db, m),
    seesMembers: await seesMembers(db, m),
    canInvite: await mayInvite(db, m, w),
  };
}
