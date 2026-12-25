import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import { notFound, staleVersion } from '../../common/app-error';
import { lockSpace } from '../../common/db-locks';
import { asJson, parseParts } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import { SONG_INCLUDE, toSongDto } from '../../common/mappers';
import type { SongRow } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { UndoMemory } from '../../common/undo-memory';
import type { PartsOfSong, UndoSubject } from '../../common/undo-memory';
import { LIMITS } from '../../contracts/api';
import type {
  RemovePartsInput,
  RemovePartsResultDto,
  SongDto,
  SongPart,
  UndoInput,
} from '../../contracts/api';
import { normalizeText } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import { RealtimeHub } from '../realtime/realtime.hub';
import { inShowSince } from './lineup-store';

/** Takes a part out of several songs at once, all of them or none, and puts it back. For one song there is SongsService.update. */
@Injectable()
export class SongPartsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  /** Nobody's readiness, key or thing to bring goes with it: it stands beside the parts and counts again when they are back. */
  async remove(
    ctx: RequestContext,
    spaceId: string,
    input: RemovePartsInput,
  ): Promise<RemovePartsResultDto> {
    const access = await this.access.planner(ctx.viewer.userId, spaceId);
    const asked = new Map<string, RemovePartsInput['parts']>();
    for (const part of input.parts)
      asked.set(part.songId, [...(asked.get(part.songId) ?? []), part]);

    const done = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const partsOf = await readParts(tx, spaceId, [...asked.keys()]);
      const again = this.undoOfSame(access, input.parts, partsOf);
      if (again !== null)
        return { again, songs: await readSongs(tx, [...asked.keys()]) };
      const taken = [...asked].map(([songId, seen]): PartsOfSong => {
        const parts = partsOf.get(songId) ?? [];
        const isStill = ({ partId, memberIds }: (typeof seen)[number]) =>
          parts.some((p) => p.id === partId && hasOnly(p, memberIds));
        if (!seen.every(isStill)) throw staleVersion(null);
        return {
          songId,
          had: parts.map((p) => p.id),
          parts: parts
            .map((part, at) => ({ part, at }))
            .filter(({ part }) => seen.some((s) => s.partId === part.id)),
        };
      });
      const next = taken.map(({ songId, parts }): [string, SongPart[]] => [
        songId,
        (partsOf.get(songId) ?? []).filter(
          (p) => !parts.some(({ part }) => part === p),
        ),
      ]);
      return {
        again: null,
        songs: await writeParts(tx, access, next),
        removed: { songs: taken, inShow: await inShowSince(tx, spaceId) },
      };
    });

    const songs = done.songs.map(toSongDto);
    if (done.again !== null) return { songs, undoId: done.again };
    this.publish(ctx, access, done.songs);
    const { undoId } = this.undo.keep(
      'removed-parts',
      undoSubject(access),
      access.member.id,
      done.removed,
    );
    return { songs, undoId };
  }

  /**
   * The undo of exactly this removal, when the same person has made it already and none of the parts is back: the answer got
   * lost on its way, and the page asks once more.
   */
  private undoOfSame(
    access: SpaceAccess,
    asked: RemovePartsInput['parts'],
    partsOf: Map<string, SongPart[]>,
  ): string | null {
    if (
      asked.some((a) => partsOf.get(a.songId)?.some((p) => p.id === a.partId))
    )
      return null;
    return this.undo.find('removed-parts', undoSubject(access), (removed) => {
      const parts = removed.songs.flatMap((song) =>
        song.parts.map(({ part }) => ({ songId: song.songId, part })),
      );
      return (
        parts.length === asked.length &&
        asked.every((a) =>
          parts.some(
            ({ songId, part }) =>
              songId === a.songId &&
              part.id === a.partId &&
              hasOnly(part, a.memberIds),
          ),
        )
      );
    });
  }

  /** Undoes `remove`, for whoever did it and still plans the show. */
  async restore(
    ctx: RequestContext,
    spaceId: string,
    { undoId }: UndoInput,
  ): Promise<SongDto[]> {
    const access = await this.access.planner(ctx.viewer.userId, spaceId);
    const songs = await this.undo.use(
      'removed-parts',
      undoSubject(access),
      undoId,
      (removed) =>
        this.prisma.$transaction(async (tx) => {
          await lockSpace(tx, spaceId);
          const now = await inShowSince(tx, spaceId);
          const isHere = (id: string) =>
            now.has(id) && removed.inShow.get(id) === now.get(id);
          const partsOf = await readParts(
            tx,
            spaceId,
            removed.songs.map((s) => s.songId),
          );
          const next = removed.songs.flatMap((song): [string, SongPart[]][] => {
            const parts = partsOf.get(song.songId);
            return parts ? [[song.songId, putBack(parts, song, isHere)]] : [];
          });
          if (next.length === 0) throw notFound(because('song/not-here'));
          return writeParts(tx, access, next);
        }),
    );
    this.publish(ctx, access, songs);
    return songs.map(toSongDto);
  }

  private publish(
    ctx: RequestContext,
    access: SpaceAccess,
    songs: SongRow[],
  ): void {
    this.hub.publish({
      entity: 'songs',
      action: 'updated',
      workspaceId: access.space.workspaceId,
      spaceId: access.space.id,
      ids: songs.map((song) => song.id),
      origin: ctx.clientId,
    });
  }
}

const undoSubject = ({ space, member }: SpaceAccess): UndoSubject => ({
  workspaceId: space.workspaceId,
  spaceId: space.id,
  memberId: member.id,
});

const hasOnly = (part: SongPart, memberIds: string[]): boolean =>
  part.memberIds.length === memberIds.length &&
  part.memberIds.every((id) => memberIds.includes(id));

/** By song id. A song that is not in this show is missing. */
async function readParts(
  tx: Tx,
  spaceId: string,
  songIds: string[],
): Promise<Map<string, SongPart[]>> {
  const rows = await tx.spaceSong.findMany({
    where: { spaceId, id: { in: songIds } },
    select: { id: true, parts: true },
  });
  return new Map(rows.map((row) => [row.id, parseParts(row.parts)]));
}

/** In the order of `ids`, without those that are gone. */
async function readSongs(tx: Tx, ids: string[]): Promise<SongRow[]> {
  const rows = await tx.spaceSong.findMany({
    where: { id: { in: ids } },
    include: SONG_INCLUDE,
  });
  return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

async function writeParts(
  tx: Tx,
  { member }: SpaceAccess,
  songs: [string, SongPart[]][],
): Promise<SongRow[]> {
  const rows: SongRow[] = [];
  for (const [id, parts] of songs)
    rows.push(
      await tx.spaceSong.update({
        where: { id },
        data: {
          parts: asJson(parts),
          version: { increment: 1 },
          updatedById: member.id,
        },
        include: SONG_INCLUDE,
      }),
    );
  return rows;
}

/** The parts of a song with those that were removed in their old places, or joined to one that was added again since. */
function putBack(
  now: SongPart[],
  { had, parts }: PartsOfSong,
  isHere: (memberId: string) => boolean,
): SongPart[] {
  const next = now.map((part) => ({ ...part }));
  for (const { part, at } of parts) {
    const memberIds = part.memberIds.filter(isHere);
    const again =
      // Somebody who was saving a person there at that moment has brought back the same one.
      next.find((p) => p.id === part.id) ??
      next.find(
        (p) =>
          !had.includes(p.id) &&
          normalizeText(p.name) === normalizeText(part.name),
      );
    if (again)
      again.memberIds = [...new Set([...again.memberIds, ...memberIds])].slice(
        0,
        LIMITS.membersPerPart,
      );
    // First to last, so everything before it is in its place already.
    else next.splice(at, 0, { ...part, memberIds });
  }
  assertRoom(
    next.length,
    LIMITS.partsPerSong,
    because('part/max', { max: LIMITS.partsPerSong }),
  );
  return next;
}
