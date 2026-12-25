import type { WriterDto } from '../contracts/api';
import { FORMER_MEMBER } from '../contracts/constants';
import { stripMemberFromParts } from '../contracts/logic';
import type { Tx } from '../database/prisma.service';
import type { RehearsalReply } from '../generated/prisma/client';
import {
  asJson,
  parseCues,
  parseParts,
  parseStringArray,
  parseWriters,
} from './json-columns';

/**
 * Strips a person from every song part and stretch of a recording in the given shows (default: every show of their club) and
 * deletes what they said there (song takes, rehearsal replies, which times suit them, what they bring). A thing that nobody
 * brings any more keeps its row: the undo of a removal puts the person back on it. A time they suggested stays too: others may
 * have answered it.
 * Bumps the version of each changed song. Returns the ids of the shows whose songs look different now.
 */
export async function stripMemberFromSpaces(
  tx: Tx,
  memberId: string,
  spaceIds?: string[],
): Promise<string[]> {
  const member = await tx.member.findUnique({
    where: { id: memberId },
    select: { workspaceId: true },
  });
  if (!member) return [];
  const targets =
    spaceIds ??
    (
      await tx.space.findMany({
        where: { workspaceId: member.workspaceId },
        select: { id: true },
      })
    ).map((s) => s.id);
  if (targets.length === 0) return [];
  const inTargets = { spaceId: { in: targets } };
  const theirs = { memberId, song: inTargets };
  const withTakes = await tx.spaceSong.findMany({
    where: { takes: { some: theirs } },
    select: { spaceId: true },
    distinct: ['spaceId'],
  });
  await tx.songTake.deleteMany({ where: theirs });
  await tx.rehearsalReply.deleteMany({
    where: { memberId, rehearsal: inTargets },
  });
  await tx.pollAnswer.deleteMany({
    where: { memberId, time: { poll: inTargets } },
  });
  await tx.gearItem.updateMany({
    where: { ...inTargets, bringers: { some: { memberId } } },
    data: { version: { increment: 1 } },
  });
  await tx.gearBringer.deleteMany({ where: { memberId, item: inTargets } });

  const songs = await tx.spaceSong.findMany({
    where: inTargets,
    select: { id: true, spaceId: true, parts: true, cues: true },
  });
  const affected = new Set(withTakes.map((s) => s.spaceId));
  for (const song of songs) {
    const parts = stripMemberFromParts(parseParts(song.parts), memberId);
    const cues = stripMemberFromParts(parseCues(song.cues), memberId);
    if (!parts.changed && !cues.changed) continue;
    await tx.spaceSong.update({
      where: { id: song.id },
      data: {
        parts: asJson(parts.parts),
        cues: asJson(cues.parts),
        version: { increment: 1 },
      },
    });
    affected.add(song.spaceId);
  }
  return [...affected];
}

/** What is different after somebody has left the club. */
export interface LeftShows {
  /** They were in these or had backstage pictures there, or somebody they invited is not an admin of them any more. */
  shows: Set<string>;
  /** Songs of these lost somebody. */
  songSpaces: Set<string>;
  lowered: Lowered;
}

/** Open invitations that lost the role of an admin, in the club or in one show. */
export type Lowered = { memberId: string; spaceId?: string }[];

/** Deletes people from their club, with everything they had and said in its shows. */
export async function deleteMembers(
  tx: Tx,
  memberIds: string[],
): Promise<LeftShows> {
  const inThese = { memberId: { in: memberIds } };
  const places = await tx.spaceMember.findMany({
    where: inThese,
    select: { spaceId: true, memberId: true },
  });
  const songSpaces = new Set<string>();
  // Whoever is in no show is on no song, and there can be hundreds of them.
  for (const id of new Set(places.map((p) => p.memberId)))
    for (const spaceId of await stripMemberFromSpaces(tx, id))
      songSpaces.add(spaceId);
  await tx.aiRun.updateMany({
    where: inThese,
    data: { memberId: null, reportText: null },
  });
  // What they wrote for others stays marked: it is not those people's own word.
  await tx.rehearsalReply.updateMany({
    where: { setById: { in: memberIds } },
    data: { setByName: FORMER_MEMBER },
  });
  await tx.pollAnswer.updateMany({
    where: { setById: { in: memberIds } },
    data: { setByName: FORMER_MEMBER },
  });
  await tx.gearBringer.updateMany({
    where: { setById: { in: memberIds } },
    data: { setByName: FORMER_MEMBER },
  });
  await tx.member.updateMany({
    where: { partsById: { in: memberIds } },
    data: { partsByName: FORMER_MEMBER },
  });
  const pictures = await tx.backstagePicture.findMany({
    where: { ...inThese, removedAt: null },
    select: { spaceId: true },
    distinct: ['spaceId'],
  });
  // Their backstage pictures go with them. What an admin kept stays with the show, without a name.
  await tx.backstagePicture.deleteMany({
    where: {
      ...inThese,
      OR: [{ isKept: false }, { removedAt: { not: null } }],
    },
  });
  await forgetHelpers(tx, memberIds);
  const lowered = await lowerInvitationsOf(tx, memberIds);
  await tx.member.deleteMany({ where: { id: { in: memberIds } } });
  const changed = [...places, ...pictures, ...lowered].flatMap(
    (p) => p.spaceId ?? [],
  );
  return { shows: new Set(changed), songSpaces, lowered };
}

/** Without the names of those who have left. Several of them become one, in the place of the latest. */
export function withFormerMembers(
  writers: WriterDto[],
  hasLeft: (memberId: string) => boolean,
): WriterDto[] {
  const isFormer = ({ memberId }: WriterDto) =>
    memberId === null || hasLeft(memberId);
  const last = writers.findLast(isFormer);
  return writers
    .filter((w) => w === last || !isFormer(w))
    .map((w) => (w === last ? { memberId: null, name: FORMER_MEMBER } : w));
}

/** The names of these people go from the notes about free time that they filled in for others. */
async function forgetHelpers(tx: Tx, memberIds: string[]): Promise<void> {
  const rows = await tx.freeTimeHelp.findMany({
    where: {
      member: { workspace: { members: { some: { id: { in: memberIds } } } } },
    },
  });
  for (const { memberId, writers } of rows) {
    const list = parseWriters(writers);
    if (!list.some((w) => w.memberId && memberIds.includes(w.memberId)))
      continue;
    const next = withFormerMembers(list, (id) => memberIds.includes(id));
    await tx.freeTimeHelp.update({
      where: { memberId },
      data: { writers: asJson(next) },
    });
  }
}

/**
 * Whoever these people invited can still join, but not as an admin: it could be another address of somebody who is none any
 * more. `stillRun`: shows that they go on running. Call it before they are deleted, which also deletes who invited whom.
 */
export async function lowerInvitationsOf(
  tx: Tx,
  memberIds: string[],
  stillRun: string[] = [],
): Promise<Lowered> {
  const where = {
    userId: null,
    invitedById: { in: memberIds },
    role: 'admin',
  };
  const inClub = await tx.member.findMany({ where, select: { id: true } });
  await tx.member.updateMany({ where, data: { role: 'member' } });
  return [
    ...inClub.map(({ id }) => ({ memberId: id })),
    ...(await lowerInvitationsToShows(tx, memberIds, { notIn: stillRun })),
  ];
}

/** The same for one show, or some. Their role in the club stays. */
export async function lowerInvitationsToShows(
  tx: Tx,
  memberIds: string[],
  spaceId: string | { notIn: string[] },
): Promise<Lowered> {
  const where = {
    spaceId,
    role: 'admin',
    member: { userId: null, invitedById: { in: memberIds } },
  };
  const inShows = await tx.spaceMember.findMany({
    where,
    select: { memberId: true, spaceId: true },
  });
  await tx.spaceMember.updateMany({ where, data: { role: 'member' } });
  return inShows;
}

/**
 * What a club admin said about songs of shows they are not in. As a member they can neither see it nor take it back.
 * Returns the ids of these shows.
 */
export async function deleteTakesOutsideShows(
  tx: Tx,
  memberId: string,
): Promise<string[]> {
  const space = { members: { none: { memberId } } };
  const songs = await tx.spaceSong.findMany({
    where: { space, takes: { some: { memberId } } },
    select: { spaceId: true },
    distinct: ['spaceId'],
  });
  await tx.songTake.deleteMany({ where: { memberId, song: { space } } });
  return songs.map((s) => s.spaceId);
}

/**
 * An account in no club is deleted some time after `lastLoginAt`. For somebody who has just left their last club that time
 * begins now: they may have signed in months ago and used the app every day.
 */
export async function countFromNow(tx: Tx, userId: string): Promise<void> {
  await tx.user.updateMany({
    where: { id: userId, memberships: { none: {} } },
    data: { lastLoginAt: new Date() },
  });
}

/** An answer as it was before. Whoever wrote it down for the person may have left the club since. */
export async function putReplyBack(
  tx: Tx,
  reply: RehearsalReply,
): Promise<void> {
  const { rehearsalId, memberId, setById } = reply;
  const hasLeft =
    setById !== null &&
    (await tx.member.count({ where: { id: setById } })) === 0;
  const row = hasLeft
    ? { ...reply, setById: null, setByName: FORMER_MEMBER }
    : reply;
  await tx.rehearsalReply.upsert({
    where: { rehearsalId_memberId: { rehearsalId, memberId } },
    create: row,
    update: row,
  });
}

/**
 * Removes song ids from every rehearsal run order in a show, also of those without a time yet. Bumps the version of each
 * changed one. Returns how many changed.
 */
export async function stripSongsFromRehearsals(
  tx: Tx,
  spaceId: string,
  songIds: string[],
): Promise<number> {
  const drop = new Set(songIds);
  const rehearsals = await tx.rehearsal.findMany({
    where: { spaceId },
    select: { id: true, songIds: true },
  });
  let changed = 0;
  for (const rehearsal of rehearsals) {
    const current = parseStringArray(rehearsal.songIds);
    const next = current.filter((id) => !drop.has(id));
    if (next.length === current.length) continue;
    await tx.rehearsal.update({
      where: { id: rehearsal.id },
      data: { songIds: asJson(next), version: { increment: 1 } },
    });
    changed++;
  }
  const polls = await tx.rehearsalPoll.findMany({
    where: { spaceId, rehearsalId: null },
    select: { id: true, songIds: true },
  });
  for (const poll of polls) {
    const current = parseStringArray(poll.songIds);
    const next = current.filter((id) => !drop.has(id));
    if (next.length === current.length) continue;
    await tx.rehearsalPoll.update({
      where: { id: poll.id },
      data: { songIds: asJson(next), version: { increment: 1 } },
    });
    changed++;
  }
  return changed;
}
