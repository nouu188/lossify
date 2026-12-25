import { recordEvent } from '../../common/club-history';
import { putReplyBack } from '../../common/data-cleanup';
import { saveGear, whoCanComeBack } from '../../common/gear-store';
import { asJson, parseCues, parseParts } from '../../common/json-columns';
import type { Viewer } from '../../common/request-context';
import { isMoved } from '../../common/undo-memory';
import type { PartPlace, UndoData } from '../../common/undo-memory';
import { LIMITS } from '../../contracts/api';
import type { SongPart } from '../../contracts/api';
import type { Tx } from '../../database/prisma.service';
import type { SpaceMember } from '../../generated/prisma/client';

type RemovedPerson = UndoData['removed-person'];

interface Place {
  workspaceId: string;
  spaceId: string;
  memberId: string;
}

/** Read before the removal, in its transaction. */
export async function whatIsLost(
  tx: Tx,
  { spaceId, memberId, role, createdAt }: SpaceMember,
): Promise<RemovedPerson> {
  const songs = await tx.spaceSong.findMany({
    where: { spaceId },
    select: { id: true, parts: true, cues: true },
  });
  return {
    role,
    removedAt: new Date(),
    createdAt,
    places: placesOf(
      songs.map((s) => ({ id: s.id, parts: parseParts(s.parts) })),
      memberId,
    ),
    stretches: placesOf(
      songs.map((s) => ({ id: s.id, parts: parseCues(s.cues) })),
      memberId,
    ),
    takes: await tx.songTake.findMany({
      where: { memberId, song: { spaceId } },
    }),
    replies: await tx.rehearsalReply.findMany({
      where: { memberId, rehearsal: { spaceId } },
      include: {
        rehearsal: {
          select: { startsAt: true, endsAt: true, location: true },
        },
      },
    }),
    gear: await tx.gearBringer.findMany({
      where: { memberId, item: { spaceId } },
    }),
    pollAnswers: await tx.pollAnswer.findMany({
      where: { memberId, time: { poll: { spaceId } } },
      include: { time: { select: { poll: { select: { state: true } } } } },
    }),
  };
}

/**
 * Role, parts, takes, answers, times that suit them and things to bring as they were. Somebody who is in the show again
 * already only gets back their places on parts that are still empty: they may have emptied their own words since, and an admin
 * may have added them on purpose without the role. What they were to bring is asked anew.
 */
export async function bringBack(
  tx: Tx,
  place: Place,
  lost: RemovedPerson,
  actor: Viewer,
) {
  const { spaceId, memberId } = place;
  const isInShow =
    (await tx.spaceMember.count({ where: { spaceId, memberId } })) > 0;
  if (isInShow) {
    const songs = await bringBackPlaces(tx, place, lost, 1);
    return {
      isAdminAgain: false,
      songsChanged: songs.changed,
      skippedSongs: songs.skipped,
      skippedRehearsals: 0,
      skippedThings: 0,
    };
  }
  await bringBackRole(tx, place, lost, actor);
  const songs = await bringBackPlaces(tx, place, lost);
  const hasTakes = await bringBackTakes(tx, place, lost);
  await bringBackPollAnswers(tx, place, lost);
  return {
    isAdminAgain: lost.role === 'admin',
    songsChanged: songs.changed || hasTakes,
    skippedSongs: songs.skipped,
    skippedRehearsals: await bringBackReplies(tx, place, lost),
    skippedThings: await bringBackGear(tx, place, lost),
  };
}

async function bringBackRole(
  tx: Tx,
  { workspaceId, spaceId, memberId }: Place,
  { role, createdAt }: RemovedPerson,
  actor: Viewer,
): Promise<void> {
  const row = await tx.spaceMember.create({
    data: { spaceId, memberId, role, createdAt },
    include: { member: { include: { user: true } } },
  });
  if (role !== 'admin') return;
  await recordEvent(tx, {
    workspaceId,
    kind: 'show-admin-added',
    actor,
    person: row.member,
    spaceId,
  });
}

async function bringBackPlaces(
  tx: Tx,
  { spaceId, memberId }: Place,
  lost: RemovedPerson,
  max?: number,
): Promise<{ changed: boolean; skipped: number }> {
  const songs = await tx.spaceSong.findMany({
    where: { spaceId },
    select: { id: true, parts: true, cues: true },
  });
  const songById = new Map(songs.map((s) => [s.id, s]));
  let changed = false;
  let skipped = 0;
  const all = [...lost.places, ...lost.stretches];
  for (const songId of new Set(all.map((p) => p.songId))) {
    const song = songById.get(songId);
    const ofSong = (p: PartPlace) => p.songId === songId;
    const places = lost.places.filter(ofSong);
    if (!song) {
      if (places.length > 0) skipped++;
      continue;
    }
    const parts = putBack(parseParts(song.parts), places, memberId, max);
    const stretches = lost.stretches.filter(ofSong);
    const cues = putBack(parseCues(song.cues), stretches, memberId, max);
    // A stretch can be gone with its recording. That is no place in the song which they have lost.
    if (parts.missed) skipped++;
    if (!parts.changed && !cues.changed) continue;
    changed = true;
    await tx.spaceSong.update({
      where: { id: songId },
      data: {
        parts: asJson(parts.parts),
        cues: asJson(cues.parts),
        version: { increment: 1 },
      },
    });
  }
  return { changed, skipped };
}

/** On songs that are still there. A club admin can have said something new without being in the show. */
async function bringBackTakes(
  tx: Tx,
  { spaceId, memberId }: Place,
  lost: RemovedPerson,
): Promise<boolean> {
  const songs = await tx.spaceSong.findMany({
    where: { spaceId, takes: { none: { memberId } } },
    select: { id: true },
  });
  const isOpen = new Set(songs.map((s) => s.id));
  const takes = lost.takes.filter(({ songId }) => isOpen.has(songId));
  await tx.songTake.createMany({ data: takes });
  return takes.length > 0;
}

/** A yes to Tuesday is not a yes to Thursday: only for rehearsals that are where and when they were. */
async function bringBackReplies(
  tx: Tx,
  { spaceId }: Place,
  lost: RemovedPerson,
): Promise<number> {
  const rehearsals = await tx.rehearsal.findMany({
    where: { spaceId, id: { in: lost.replies.map((r) => r.rehearsalId) } },
  });
  const rehearsalById = new Map(rehearsals.map((r) => [r.id, r]));
  let skipped = 0;
  for (const { rehearsal: then, ...reply } of lost.replies) {
    const rehearsal = rehearsalById.get(reply.rehearsalId);
    if (!rehearsal) continue;
    if (isMoved(rehearsal, then)) {
      if (rehearsal.endsAt.getTime() > Date.now()) skipped++;
      continue;
    }
    await putReplyBack(tx, reply);
  }
  return skipped;
}

/**
 * Only for times that are still there. One that got longer is another time, with another id. An answer to a question that is
 * over by now would say that they had suggested that time.
 */
async function bringBackPollAnswers(
  tx: Tx,
  { spaceId, memberId }: Place,
  lost: RemovedPerson,
): Promise<void> {
  const times = await tx.pollTime.findMany({
    where: { poll: { spaceId }, answers: { none: { memberId } } },
    include: { poll: { select: { state: true } } },
  });
  const timeById = new Map(times.map((time) => [time.id, time]));
  const answers = lost.pollAnswers.flatMap(({ time: then, ...answer }) => {
    const time = timeById.get(answer.timeId);
    const isOver = then.poll.state === 'open' && time?.poll.state !== 'open';
    return time && !isOver ? answer : [];
  });
  await tx.pollAnswer.createMany({
    data: await whoCanComeBack(tx, spaceId, answers),
  });
}

/**
 * Only what is still theirs: nobody new was asked, and it still has to be brought. Whoever was on it with them and came back
 * by an undo of their own has the date from then.
 */
async function bringBackGear(
  tx: Tx,
  { spaceId }: Place,
  lost: RemovedPerson,
): Promise<number> {
  const people = await whoCanComeBack(tx, spaceId, lost.gear);
  const things = await tx.gearItem.findMany({
    where: { spaceId, id: { in: lost.gear.map(({ itemId }) => itemId) } },
    include: { bringers: true },
  });
  let skipped = 0;
  for (const person of people) {
    const thing = things.find(({ id }) => id === person.itemId);
    const isTheirs =
      thing &&
      !thing.isOff &&
      thing.atVenue === null &&
      thing.bringers.every(({ createdAt }) => createdAt <= lost.removedAt);
    if (isTheirs) {
      const bringers = [...thing.bringers, person];
      await saveGear(tx, spaceId, thing, { ...thing, bringers });
    } else skipped++;
  }
  return skipped;
}

/** What somebody can stand on: a part of a song, or a stretch of its recording. */
type Spot = Pick<SongPart, 'id' | 'memberIds'>;

/** Every part, or stretch of a recording, that this person is on, and where they stand among the people on it. */
export function placesOf(
  songs: { id: string; parts: Spot[] }[],
  memberId: string,
): PartPlace[] {
  return songs.flatMap((song) =>
    song.parts.flatMap((part) => {
      const index = part.memberIds.indexOf(memberId);
      return index < 0 ? [] : [{ songId: song.id, partId: part.id, index }];
    }),
  );
}

/**
 * Puts the person back on the parts of one song that still exist, at their old position. Whoever took over stays.
 * `max`: how many people a part can have with them. `missed`: a part is gone, or full by now.
 */
export function putBack<T extends Spot>(
  parts: T[],
  places: PartPlace[],
  memberId: string,
  max: number = LIMITS.membersPerPart,
): { parts: T[]; changed: boolean; missed: boolean } {
  const placeOf = new Map(places.map((place) => [place.partId, place]));
  let changed = false;
  let found = 0;
  const next = parts.map((part) => {
    const place = placeOf.get(part.id);
    if (!place) return part;
    const isOn = part.memberIds.includes(memberId);
    if (!isOn && part.memberIds.length >= max) return part;
    found++;
    if (isOn) return part;
    changed = true;
    return {
      ...part,
      memberIds: part.memberIds.toSpliced(place.index, 0, memberId),
    };
  });
  return { parts: next, changed, missed: found < places.length };
}
