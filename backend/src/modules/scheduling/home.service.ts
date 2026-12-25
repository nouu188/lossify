import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import {
  parseCover,
  parseLineup,
  parseParts,
  parseStringArray,
} from '../../common/json-columns';
import {
  bySpace,
  loadSpaceSummaries,
  rehearsalIncludeFor,
} from '../../common/mappers';
import { loadOwnGear } from '../../common/gear-list';
import { PrismaService } from '../../database/prisma.service';
import {
  DAY,
  lineupNumbers,
  lineupSongIds,
  partsOfMember,
} from '../../contracts/logic';
import type {
  HomeDto,
  HomeShowDto,
  HomeSongDto,
  LineupSection,
  Readiness,
  RehearsalDto,
  SpaceSummaryDto,
} from '../../contracts/api';
import type { SongTake, SpaceSong } from '../../generated/prisma/client';
import { loadHelp } from './free-time-help';
import { loadCallContext, toRehearsalDtos } from './rehearsals.service';

const SHOW_GRACE_MS = DAY; // shows stay on Home until a day after their event
const NEXT_REHEARSALS = 5;
const AVAILABILITY_WINDOW_MS = 14 * DAY;

type SongWithTakes = SpaceSong & { takes: SongTake[] };

/** A lineup song that the person is on. `number` is its place in the running order, from 1. */
export interface MySong {
  song: SongWithTakes;
  number: number;
  myParts: string[];
}

export interface MyShow extends Omit<HomeShowDto, 'songs' | 'gear'> {
  songs: MySong[];
}

@Injectable()
export class HomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async home(userId: string, workspaceId: string): Promise<HomeDto> {
    const { member, workspace } = await this.access.workspace(
      userId,
      workspaceId,
    );
    const { shows, ...rest } = await this.schedule(userId, workspaceId);
    const help = await loadHelp(this.prisma, [member.id], workspace.timezone);
    const gear = await loadOwnGear(
      this.prisma,
      member.id,
      shows.map((show) => show.space.id),
      workspace.timezone,
    );
    return {
      ...rest,
      freeTimeHelp: help.get(member.id) ?? null,
      shows: shows.map((show) => ({
        ...show,
        songs: show.songs.map(toHomeSongDto),
        gear: gear.get(show.space.id) ?? { bringBy: null, things: [] },
      })),
    };
  }

  /** The caller's shows, their lineup songs and their next rehearsals, for Home and for the assistant. */
  async schedule(
    userId: string,
    workspaceId: string,
  ): Promise<Omit<HomeDto, 'shows' | 'freeTimeHelp'> & { shows: MyShow[] }> {
    const { member, isAdmin } = await this.access.workspace(
      userId,
      workspaceId,
    );
    const now = Date.now();

    const memberships = await this.prisma.spaceMember.findMany({
      where: {
        memberId: member.id,
        space: { workspaceId, eventAt: { gte: new Date(now - SHOW_GRACE_MS) } },
      },
      include: { space: true },
    });
    const spaces = memberships
      .map((m) => m.space)
      .sort((a, b) => a.eventAt.getTime() - b.eventAt.getTime());

    const summaries = await loadSpaceSummaries(this.prisma, spaces, {
      memberId: member.id,
      isWorkspaceAdmin: isAdmin,
    });
    const spaceIds = spaces.map((s) => s.id);
    const songs = bySpace(
      await this.prisma.spaceSong.findMany({
        where: { spaceId: { in: spaceIds } },
        include: { takes: { where: { memberId: member.id } } },
      }),
    );
    const rehearsals = await this.nextRehearsals(summaries, member.id);
    const lineupOf = new Map(spaces.map((s) => [s.id, parseLineup(s.lineup)]));

    const shows = summaries.map((space): MyShow => ({
      space,
      songs: myLineupSongs(
        lineupOf.get(space.id) ?? [],
        songs.get(space.id) ?? [],
        member.id,
      ),
      nextRehearsals: rehearsals.get(space.id) ?? [],
    }));

    const upcomingSlots = await this.prisma.availabilitySlot.count({
      where: {
        memberId: member.id,
        endsAt: { gt: new Date(now) },
        startsAt: { lt: new Date(now + AVAILABILITY_WINDOW_MS) },
      },
    });
    return { shows, hasUpcomingAvailability: upcomingSlots > 0 };
  }

  /** The next few rehearsals of each show that call this person. */
  private async nextRehearsals(
    spaces: SpaceSummaryDto[],
    memberId: string,
  ): Promise<Map<string, RehearsalDto[]>> {
    const ahead = await this.prisma.rehearsal.findMany({
      where: {
        spaceId: { in: spaces.map((s) => s.id) },
        endsAt: { gt: new Date() },
      },
      select: { id: true, spaceId: true, fullCast: true, songIds: true },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    const songIds = ahead.flatMap((r) => parseStringArray(r.songIds));
    const ctx = await loadCallContext(
      this.prisma,
      spaces.map((s) => s.id),
      [...new Set(songIds)],
    );
    const isOnSong = (songId: string) =>
      partsOfMember(ctx.partsBySongId[songId] ?? [], memberId).length > 0;
    const mine = ahead.filter(
      (r) => r.fullCast || parseStringArray(r.songIds).some(isOnSong),
    );
    const next = [...bySpace(mine).values()].flatMap((of) =>
      of.slice(0, NEXT_REHEARSALS),
    );
    // Home asks for your own answer. Everybody's are on the show's page, for its admins.
    const viewer = { memberId, canManage: false };
    const rows = bySpace(
      await this.prisma.rehearsal.findMany({
        where: { id: { in: next.map((r) => r.id) } },
        include: rehearsalIncludeFor(viewer),
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      }),
    );
    return new Map(
      spaces.map(({ id }) => [
        id,
        toRehearsalDtos(rows.get(id) ?? [], ctx, viewer),
      ]),
    );
  }
}

/** Lineup songs in running order where the person is on at least one part. */
function myLineupSongs(
  lineup: LineupSection[],
  songs: SongWithTakes[],
  memberId: string,
): MySong[] {
  const numbers = lineupNumbers(lineup);
  const songById = new Map(songs.map((s) => [s.id, s]));
  return lineupSongIds(lineup).flatMap((songId): MySong[] => {
    const song = songById.get(songId);
    if (!song) return [];
    const myParts = partsOfMember(parseParts(song.parts), memberId);
    return myParts.length > 0
      ? [{ song, number: numbers[songId], myParts }]
      : [];
  });
}

const toHomeSongDto = ({ song, myParts }: MySong): HomeSongDto => ({
  songId: song.id,
  title: song.title,
  tone: song.tone,
  toneChange: song.toneChange,
  recordingUrl: song.recordingUrl,
  cover: parseCover(song.cover, song.dedupeKey),
  myParts,
  myReadiness: readinessOf(song),
});

/** Loaded with the takes of one person only. */
export const readinessOf = (song: SongWithTakes) =>
  (song.takes[0]?.readiness ?? null) as Readiness | null;
