import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import { recordEvent } from '../../common/club-history';
import { lockClub, lockSpace } from '../../common/db-locks';
import { loadGear, renameGear } from '../../common/gear-list';
import type { GearRow } from '../../common/gear-list';
import { saveGear } from '../../common/gear-store';
import {
  asJson,
  parseParts,
  parseStringArray,
} from '../../common/json-columns';
import type { RequestContext } from '../../common/request-context';
import { UndoMemory } from '../../common/undo-memory';
import type {
  NamedPartsDto,
  NamePartsInput,
  PartNameDto,
  SongPart,
} from '../../contracts/api';
import type { Language } from '../../contracts/language';
import {
  hasOldName,
  partNames,
  renameParts,
  renameSongParts,
  sameName,
} from '../../contracts/logic';
import type { PartNames } from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import type { Db } from '../../database/prisma.service';
import { RealtimeHub } from '../realtime/realtime.hub';

/** Everything of a club that holds the name of a part. */
interface Stored {
  list: string[];
  people: { id: string; parts: string[] }[];
  songs: {
    id: string;
    spaceId: string;
    parts: SongPart[];
  }[];
  /** Things to bring, by show. */
  gear: Map<string, GearRow[]>;
}

/** The first parts of a club in the other language, wherever a name of them is stored. */
@Injectable()
export class PartNamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  /** What rename() would change. */
  async preview(
    userId: string,
    workspaceId: string,
    language: Language,
  ): Promise<PartNameDto[]> {
    await this.access.workspaceAdmin(userId, workspaceId);
    const stored = await readNames(this.prisma, workspaceId);
    return stillOld(stored, partNames(language, stored.list));
  }

  async rename(
    ctx: RequestContext,
    workspaceId: string,
    { language, only }: NamePartsInput,
  ): Promise<NamedPartsDto> {
    const { member } = await this.access.workspaceAdmin(
      ctx.viewer.userId,
      workspaceId,
    );
    const done = await this.prisma.$transaction(async (tx) => {
      await lockClub(tx, workspaceId);
      const spaces = await tx.space.findMany({
        where: { workspaceId },
        select: { id: true },
      });
      for (const { id } of spaces) await lockSpace(tx, id);
      const stored = await readNames(tx, workspaceId);
      const names = partNames(language, stored.list, only);
      const renamed = stillOld(stored, names);
      if (renamed.length === 0) return null;

      const isOld = (name: string) => hasOldName(names, name);
      if (stored.list.some(isOld))
        await tx.workspace.update({
          where: { id: workspaceId },
          data: { parts: asJson(renameParts(stored.list, names)) },
        });
      const people = stored.people.filter((p) => p.parts.some(isOld));
      for (const { id, parts } of people)
        await tx.member.update({
          where: { id },
          data: { capabilities: asJson(renameParts(parts, names)) },
        });
      const songs = stored.songs.filter((song) =>
        song.parts.some((part) => isOld(part.name)),
      );
      for (const { id, parts } of songs)
        await tx.spaceSong.update({
          where: { id },
          data: {
            parts: asJson(renameSongParts(parts, names)),
            version: { increment: 1 },
            updatedById: member.id,
          },
        });
      const lists: string[] = [];
      for (const [spaceId, rows] of stored.gear) {
        const steps = renameGear(rows, names);
        if (steps.length === 0) continue;
        for (const { row, next } of steps)
          await saveGear(tx, spaceId, row, next);
        // For calendars: the entry about the gear has the names in it.
        await tx.space.update({
          where: { id: spaceId },
          data: { updatedAt: new Date() },
        });
        lists.push(spaceId);
      }
      await recordEvent(tx, {
        workspaceId,
        kind: language === 'vi' ? 'parts-in-vietnamese' : 'parts-in-english',
        actor: ctx.viewer,
      });
      return {
        names,
        people: people.map((p) => p.id),
        shows: new Set(songs.map((song) => song.spaceId)),
        lists,
        undoable: renamed
          .filter(({ joins }) => !joins)
          .map(({ from, to }) => ({ from: to, to: from })),
      };
    });
    if (!done) return { undoable: [], changed: false };
    this.undo.renameParts(workspaceId, done.names);
    this.publish(ctx, workspaceId, done);
    return { undoable: done.undoable, changed: true };
  }

  private publish(
    { clientId: origin }: RequestContext,
    workspaceId: string,
    {
      people,
      shows,
      lists,
    }: { people: string[]; shows: Set<string>; lists: string[] },
  ): void {
    this.hub.publish({
      workspaceId,
      entity: 'workspace',
      action: 'updated',
      origin,
    });
    if (people.length > 0)
      this.hub.publish({
        workspaceId,
        entity: 'members',
        action: 'updated',
        ids: people,
        origin,
      });
    for (const spaceId of shows)
      this.hub.publish({
        workspaceId,
        spaceId,
        entity: 'songs',
        action: 'changed',
        origin,
      });
    for (const spaceId of lists)
      this.hub.publish({
        workspaceId,
        spaceId,
        entity: 'gear',
        action: 'changed',
        origin,
      });
  }
}

async function readNames(db: Db, workspaceId: string): Promise<Stored> {
  const club = await db.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: {
      parts: true,
      members: { select: { id: true, capabilities: true } },
      spaces: { select: { id: true } },
    },
  });
  const songs = await db.spaceSong.findMany({
    where: { space: { workspaceId } },
    select: { id: true, spaceId: true, parts: true },
  });
  return {
    list: parseStringArray(club.parts),
    people: club.members.map(({ id, capabilities }) => ({
      id,
      parts: parseStringArray(capabilities),
    })),
    songs: songs.map((song) => ({ ...song, parts: parseParts(song.parts) })),
    gear: await loadGear(
      db,
      club.spaces.map(({ id }) => id),
    ),
  };
}

const namesIn = ({ list, people, songs, gear }: Stored): string[] => [
  ...new Set([
    ...list,
    ...people.flatMap((p) => p.parts),
    ...songs.flatMap((song) => song.parts.map((part) => part.name)),
    ...[...gear.values()].flat().map((row) => row.name),
  ]),
];

/** The old names that the club really has, each once, in the order of `names`. */
function stillOld(stored: Stored, names: PartNames): PartNameDto[] {
  const used = namesIn(stored);
  const found = [...names].flatMap(([old, to]) => {
    const from = used.find((name) => sameName(name, old));
    return from ? [{ from, to }] : [];
  });
  return found.map((name) => ({
    ...name,
    // Somebody uses it already, or the club has the part under two old names.
    joins:
      used.some((other) => sameName(other, name.to)) ||
      found.filter(({ to }) => to === name.to).length > 1,
  }));
}
