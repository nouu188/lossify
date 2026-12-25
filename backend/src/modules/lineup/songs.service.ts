import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import {
  fieldError,
  forbidden,
  notFound,
  staleVersion,
  validation,
} from '../../common/app-error';
import type { FieldError } from '../../common/app-error';
import { stripSongsFromRehearsals } from '../../common/data-cleanup';
import { lockSpace } from '../../common/db-locks';
import { asJson, parseCues, parseParts } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import { SONG_INCLUDE, toSongDto } from '../../common/mappers';
import type { SongRow } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { UndoMemory } from '../../common/undo-memory';
import type { UndoData, UndoSubject } from '../../common/undo-memory';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { LIMITS } from '../../contracts/api';
import type {
  CreateSongInput,
  CreateSongResultDto,
  DeleteSongResultDto,
  LineupSection,
  SetCuesInput,
  SongCue,
  SongDto,
  SongPart,
  UndoInput,
  UpdateMySongInput,
  UpdateSongInput,
} from '../../contracts/api';
import {
  insertSong,
  isFinalized,
  partsOfMember,
  removeSong,
  songDedupeKey,
} from '../../contracts/logic';
import { because, why } from '../../contracts/problems';
import { RealtimeHub } from '../realtime/realtime.hub';
import {
  duplicateSongError,
  inShowSince,
  readLineup,
  writeLineup,
} from './lineup-store';

/**
 * Songs of one show. Managers edit and remove any song; the person who proposed one may do the same
 * while it is still an idea. Everyone in the show has their own take and may mark up the recording.
 */
@Injectable()
export class SongsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  async list(userId: string, spaceId: string): Promise<SongDto[]> {
    await this.access.space(userId, spaceId);
    const rows = await this.prisma.spaceSong.findMany({
      where: { spaceId },
      include: SONG_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toSongDto);
  }

  async create(
    ctx: RequestContext,
    spaceId: string,
    input: CreateSongInput,
  ): Promise<CreateSongResultDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    if (input.sectionId && !access.canManage) {
      throw forbidden(because('song/only-admins-add'));
    }
    const dedupeKey = songDedupeKey(input.title, input.artist);

    const result = await this.prisma
      .$transaction(async (tx) => {
        await lockSpace(tx, spaceId);
        await assertFits(tx, spaceId, dedupeKey);
        const song = await tx.spaceSong.create({
          data: {
            spaceId,
            title: input.title,
            artist: input.artist,
            dedupeKey,
            recordingUrl: input.recordingUrl,
            durationSec: input.durationSec,
            recordingTone: input.recordingTone,
            chartUrl: input.chartUrl,
            tone: input.tone,
            toneChange: input.toneChange,
            tempo: input.tempo,
            meter: input.meter,
            notes: input.notes,
            parts: asJson([]),
            proposedById: access.member.id,
          },
          include: SONG_INCLUDE,
        });
        if (!input.sectionId) return { song, lineup: undefined };
        const next = insertSong(
          await readLineup(tx, spaceId),
          song.id,
          input.sectionId,
        );
        await writeLineup(tx, spaceId, next);
        return { song, lineup: next };
      })
      .catch((err: unknown) => this.rethrowDuplicate(err, spaceId, dedupeKey));

    const base = {
      workspaceId: access.space.workspaceId,
      spaceId,
      origin: ctx.clientId,
    };
    this.hub.publish({
      ...base,
      entity: 'songs',
      action: 'created',
      ids: [result.song.id],
    });
    if (result.lineup) {
      this.hub.publish({ ...base, entity: 'lineup', action: 'changed' });
    }
    return {
      song: toSongDto(result.song),
      ...(result.lineup ? { lineup: result.lineup } : {}),
    };
  }

  async update(
    ctx: RequestContext,
    spaceId: string,
    songId: string,
    input: UpdateSongInput,
  ): Promise<SongDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    const parts: SongPart[] = input.parts.map((p) => ({
      id: p.id ?? randomUUID(),
      name: p.name,
      memberIds: p.memberIds,
    }));
    // Set inside the transaction before any write, so the race handler knows which key lost.
    let dedupeKey = '';

    const updated = await this.prisma
      .$transaction(async (tx) => {
        await lockSpace(tx, spaceId);
        const current = await tx.spaceSong.findFirst({
          where: { id: songId, spaceId },
          include: SONG_INCLUDE,
        });
        if (!current) throw notFound(because('song/not-here'));
        if (!access.canManage) {
          await this.assertOwnIdea(tx, current, access.member.id);
        }
        // Before the people on its parts: somebody may have left the show since the form was opened.
        if (current.version !== input.version) {
          throw staleVersion(toSongDto(current));
        }
        const cast = JSON.stringify(parseParts(current.parts));
        if (!access.canManage && JSON.stringify(parts) !== cast) {
          throw forbidden(because('song/only-admins-cast'));
        }

        // Every person on a part must be in this show.
        const showMembers = new Set(
          (
            await tx.spaceMember.findMany({
              where: { spaceId },
              select: { memberId: true },
            })
          ).map((m) => m.memberId),
        );
        const errors: FieldError[] = [];
        input.parts.forEach((part, i) =>
          part.memberIds.forEach((memberId, j) => {
            if (!showMembers.has(memberId)) {
              errors.push(
                fieldError(
                  `body.parts.${i}.memberIds.${j}`,
                  why('person/not-in-show'),
                ),
              );
            }
          }),
        );
        if (errors.length > 0) throw validation(errors, 'member/not-in-space');

        dedupeKey = songDedupeKey(input.title, input.artist);
        const clash = await tx.spaceSong.findUnique({
          where: { spaceId_dedupeKey: { spaceId, dedupeKey } },
          include: SONG_INCLUDE,
        });
        if (clash && clash.id !== songId) {
          throw duplicateSongError(clash, await readLineup(tx, spaceId));
        }

        return tx.spaceSong.update({
          where: { id: songId },
          data: {
            title: input.title,
            artist: input.artist,
            dedupeKey,
            recordingUrl: input.recordingUrl,
            durationSec: input.durationSec,
            recordingTone: input.recordingTone,
            chartUrl: input.chartUrl,
            tone: input.tone,
            toneChange: input.toneChange,
            tempo: input.tempo,
            meter: input.meter,
            notes: input.notes,
            // Markers are positions in one recording; they mean nothing in another.
            ...(input.recordingUrl === current.recordingUrl
              ? {}
              : { cues: asJson([]) }),
            ...(input.cover ? { cover: asJson(input.cover) } : {}),
            parts: asJson(parts),
            version: { increment: 1 },
            updatedById: access.member.id,
          },
          include: SONG_INCLUDE,
        });
      })
      .catch((err: unknown) => this.rethrowDuplicate(err, spaceId, dedupeKey));

    this.publishUpdated(ctx, access, songId);
    return toSongDto(updated);
  }

  /** The caller's own take: like, readiness (people on a part only) and the key that suits them. */
  async updateMine(
    ctx: RequestContext,
    spaceId: string,
    songId: string,
    input: UpdateMySongInput,
  ): Promise<SongDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    const memberId = access.member.id;
    const song = await this.prisma.$transaction(async (tx) => {
      const current = await tx.spaceSong.findFirst({
        where: { id: songId, spaceId },
        include: { takes: { where: { memberId } } },
      });
      if (!current) throw notFound(because('song/not-here'));
      if (
        input.readiness &&
        partsOfMember(parseParts(current.parts), memberId).length === 0
      ) {
        throw forbidden(because('song/not-on-it'));
      }
      const before = current.takes[0];
      const take = {
        liked: input.liked ?? before?.liked ?? false,
        readiness:
          input.readiness === undefined
            ? (before?.readiness ?? null)
            : input.readiness,
        tone: input.tone === undefined ? (before?.tone ?? null) : input.tone,
      };
      if (!take.liked && take.readiness === null && take.tone === null) {
        await tx.songTake.deleteMany({ where: { songId, memberId } });
      } else {
        await tx.songTake.upsert({
          where: { songId_memberId: { songId, memberId } },
          create: { songId, memberId, ...take },
          update: take,
        });
      }
      return tx.spaceSong.findUniqueOrThrow({
        where: { id: songId },
        include: SONG_INCLUDE,
      });
    });
    this.publishUpdated(ctx, access, songId);
    return toSongDto(song);
  }

  /** Markers in the recording, shared by the show. The last full list wins; the song's version is not bumped. */
  async setCues(
    ctx: RequestContext,
    spaceId: string,
    songId: string,
    input: SetCuesInput,
  ): Promise<SongDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    const song = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const current = await tx.spaceSong.findFirst({
        where: { id: songId, spaceId },
        select: { cues: true },
      });
      if (!current) throw notFound(because('song/not-here'));
      const before = new Map(
        parseCues(current.cues).map((c) => [c.id, c.memberIds]),
      );
      const inShow = await tx.spaceMember.findMany({
        where: { spaceId },
        select: { memberId: true },
      });
      const isInShow = new Set(inShow.map((m) => m.memberId));
      const cues: SongCue[] = input.cues
        .map(({ id = randomUUID(), memberIds, ...cue }) => ({
          ...cue,
          id,
          // Somebody may have left while a page still showed them there. The rest of the list counts all the same.
          memberIds: (memberIds ?? before.get(id) ?? []).filter((m) =>
            isInShow.has(m),
          ),
        }))
        .sort((a, b) => a.atSec - b.atSec);
      return tx.spaceSong.update({
        where: { id: songId },
        data: { cues: asJson(cues) },
        include: SONG_INCLUDE,
      });
    });
    this.publishUpdated(ctx, access, songId);
    return toSongDto(song);
  }

  /** The song, its parts and what people said about it can be brought back for a while. */
  async remove(
    ctx: RequestContext,
    spaceId: string,
    songId: string,
  ): Promise<DeleteSongResultDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);

    const result = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const song = await tx.spaceSong.findFirst({
        where: { id: songId, spaceId },
        include: { takes: true },
      });
      if (!song) throw notFound(because('song/not-here'));
      if (!access.canManage) {
        await this.assertOwnIdea(tx, song, access.member.id);
      }
      const lineup: LineupSection[] = await readLineup(tx, spaceId);
      const nextLineup = removeSong(lineup, songId);
      const removedFromRehearsals = await stripSongsFromRehearsals(
        tx,
        spaceId,
        [songId],
      );
      await writeLineup(tx, spaceId, nextLineup);
      await tx.spaceSong.delete({ where: { id: songId } });
      const inShow = await inShowSince(tx, spaceId);
      return { lineup: nextLineup, removedFromRehearsals, song, inShow };
    });

    const base = {
      workspaceId: access.space.workspaceId,
      spaceId,
      origin: ctx.clientId,
    };
    this.hub.publish({
      ...base,
      entity: 'songs',
      action: 'deleted',
      ids: [songId],
    });
    this.hub.publish({ ...base, entity: 'lineup', action: 'changed' });
    if (result.removedFromRehearsals > 0) {
      this.hub.publish({ ...base, entity: 'rehearsals', action: 'changed' });
      this.hub.publish({
        ...base,
        entity: 'rehearsal-polls',
        action: 'changed',
      });
    }
    const { takes, ...song } = result.song;
    const { undoId } = this.undo.keep(
      'deleted-song',
      undoSubject(access, songId),
      access.member.id,
      { song, takes, inShow: result.inShow },
    );
    return { lineup: result.lineup, undoId };
  }

  /** Undoes `remove`, for whoever has its id and is still in the show. The song comes back as an idea. */
  async restore(
    ctx: RequestContext,
    spaceId: string,
    songId: string,
    { undoId }: UndoInput,
  ): Promise<SongDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    const song = await this.undo.use(
      'deleted-song',
      undoSubject(access, songId),
      undoId,
      (deleted) => {
        const { dedupeKey } = deleted.song;
        return this.prisma
          .$transaction(async (tx) => {
            await lockSpace(tx, spaceId);
            await assertFits(tx, spaceId, dedupeKey);
            return bringSongBack(tx, deleted);
          })
          .catch((err: unknown) =>
            this.rethrowDuplicate(err, spaceId, dedupeKey),
          );
      },
    );
    this.hub.publish({
      workspaceId: access.space.workspaceId,
      spaceId,
      entity: 'songs',
      action: 'created',
      ids: [songId],
      origin: ctx.clientId,
    });
    return toSongDto(song);
  }

  /** People who are not managers may touch a song only while it is their own idea. */
  private async assertOwnIdea(
    tx: Tx,
    song: { id: string; spaceId: string; proposedById: string | null },
    memberId: string,
  ): Promise<void> {
    if (isFinalized(await readLineup(tx, song.spaceId), song.id)) {
      throw forbidden(because('song/only-admins-lineup'));
    }
    if (song.proposedById !== memberId) {
      throw forbidden(because('song/only-proposer'));
    }
  }

  private publishUpdated(
    ctx: RequestContext,
    access: SpaceAccess,
    songId: string,
  ): void {
    this.hub.publish({
      entity: 'songs',
      action: 'updated',
      workspaceId: access.space.workspaceId,
      spaceId: access.space.id,
      ids: [songId],
      origin: ctx.clientId,
    });
  }

  /**
   * Two writes with the same dedupe key that both pass the pre-check: the unique index decides,
   * the loser gets 409 song/duplicate with the winning song. Anything else is rethrown unchanged.
   */
  private async rethrowDuplicate(
    err: unknown,
    spaceId: string,
    dedupeKey: string,
  ): Promise<never> {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002' &&
      dedupeKey !== ''
    ) {
      const row = await this.prisma.spaceSong.findUnique({
        where: { spaceId_dedupeKey: { spaceId, dedupeKey } },
        include: SONG_INCLUDE,
      });
      if (row) {
        throw duplicateSongError(row, await readLineup(this.prisma, spaceId));
      }
    }
    throw err;
  }
}

const undoSubject = (access: SpaceAccess, songId: string): UndoSubject => ({
  workspaceId: access.space.workspaceId,
  spaceId: access.space.id,
  songId,
});

/** A song comes into a show once, and only while there is room. */
async function assertFits(
  tx: Tx,
  spaceId: string,
  dedupeKey: string,
): Promise<void> {
  const clash = await tx.spaceSong.findUnique({
    where: { spaceId_dedupeKey: { spaceId, dedupeKey } },
    include: SONG_INCLUDE,
  });
  if (clash) throw duplicateSongError(clash, await readLineup(tx, spaceId));
  const songs = await tx.spaceSong.count({ where: { spaceId } });
  assertRoom(
    songs + 1,
    LIMITS.songsPerShow,
    because('song/max', { max: LIMITS.songsPerShow }),
  );
}

/** As it would be now without the deletion: whoever has left since is not on it, also when they are in the show again. */
async function bringSongBack(
  tx: Tx,
  { song, takes, inShow: before }: UndoData['deleted-song'],
): Promise<SongRow> {
  const now = await inShowSince(tx, song.spaceId);
  const hasLeft = (id: string) =>
    before.has(id) && before.get(id) !== now.get(id);
  const inClub = await tx.member.findMany({
    where: { workspace: { spaces: { some: { id: song.spaceId } } } },
    select: { id: true, role: true },
  });
  const roleOf = new Map(inClub.map((m) => [m.id, m.role]));
  const stillHere = (id: string | null) => (id && roleOf.has(id) ? id : null);
  const withoutLeft = <T extends { memberIds: string[] }>(places: T[]): T[] =>
    places.map((place) => ({
      ...place,
      memberIds: place.memberIds.filter((id) => now.has(id) && !hasLeft(id)),
    }));
  await tx.spaceSong.create({
    data: {
      ...song,
      cover: song.cover === null ? undefined : asJson(song.cover),
      cues: asJson(withoutLeft(parseCues(song.cues))),
      parts: asJson(withoutLeft(parseParts(song.parts))),
      proposedById: stillHere(song.proposedById),
      updatedById: stillHere(song.updatedById),
      // A form that was open all the time is out of date.
      version: song.version + 1,
    },
  });
  await tx.songTake.createMany({
    // Club admins have a word on songs of shows they are not in.
    data: takes.filter(
      ({ memberId }) =>
        !hasLeft(memberId) &&
        (now.has(memberId) || roleOf.get(memberId) === 'admin'),
    ),
  });
  return tx.spaceSong.findUniqueOrThrow({
    where: { id: song.id },
    include: SONG_INCLUDE,
  });
}
