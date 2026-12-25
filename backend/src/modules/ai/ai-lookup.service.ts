import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess, WorkspaceAccess } from '../../common/access.service';
import { AppError } from '../../common/app-error';
import { parseLineup, parseStringArray } from '../../common/json-columns';
import type { RequestContext } from '../../common/request-context';
import type {
  LineupSection,
  RehearsalWarning,
  SongDto,
  SongPart,
  SpaceAvailabilityDto,
} from '../../contracts/api';
import type { AiProposalDto } from '../../contracts/ai';
import type { Language } from '../../contracts/language';
import {
  DAY,
  WEEKDAYS,
  normalizeText,
  pruneLineup,
  zonedParts,
} from '../../contracts/logic';
import type { WarningContext } from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import type { Space } from '../../generated/prisma/client';
import { SongsService } from '../lineup/songs.service';
import { AvailabilityService } from '../scheduling/availability.service';
import { clubRehearsals, warningsFor } from '../scheduling/rehearsals.service';
import type { Codes, NameGuard } from './ai-names';
import { lineupMark } from './ai-proposals.service';

/** What every tool of one answer shares. The person's rights are read again before each tool. */
export interface ToolRun extends WorkspaceAccess {
  ctx: RequestContext;
  codes: Codes;
  names: NameGuard;
  /** The show on the person's screen. */
  pageSpaceId: string | null;
  /** What is written for the person, in the suggestions, is in this language. */
  language: Language;
  conversationId: string;
  messageId: string;
  /** Prepared in this answer. */
  proposals: AiProposalDto[];
  onProposal: (proposal: AiProposalDto) => void;
}

/** Something the model should know and can act on. Its text is sent to the model: no names, no ids. */
export class ToolError extends Error {}

export interface ShowData {
  access: SpaceAccess;
  songs: SongDto[];
  songById: Map<string, SongDto>;
  lineup: LineupSection[];
  /** Of the running order as stored, to notice later that somebody changed it. */
  storedLineupMark: string;
  partsBySongId: Record<string, SongPart[]>;
  members: { id: string; capabilities: string[] }[];
}

/** Turns codes into club data the person may see. Every read goes through their own permissions. */
@Injectable()
export class AiLookupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly songs: SongsService,
    private readonly availability: AvailabilityService,
  ) {}

  /** Shows the person can open, by date. */
  visibleShows(run: ToolRun): Promise<Space[]> {
    const mine = { members: { some: { memberId: run.member.id } } };
    return this.prisma.space.findMany({
      where: { workspaceId: run.workspace.id, ...(run.isAdmin ? {} : mine) },
      orderBy: [{ eventAt: 'asc' }, { id: 'asc' }],
    });
  }

  /** The show with this code; without one the show on screen, then the next one, then the latest. */
  async show(run: ToolRun, code?: string): Promise<ShowData> {
    if (code) {
      const id = run.codes.id('show', code);
      if (!id) throw new ToolError(`There is no show ${code} in this chat.`);
      return this.load(run, id);
    }
    if (run.pageSpaceId) return this.load(run, run.pageSpaceId);
    const shows = await this.visibleShows(run);
    const next = shows.find((s) => s.eventAt.getTime() > Date.now() - DAY);
    const show = next ?? shows.at(-1);
    if (!show) throw new ToolError('The person is not in any show yet.');
    return this.load(run, show.id);
  }

  /** A song by its code, with the show it is in. */
  async song(
    run: ToolRun,
    code: string,
  ): Promise<{ show: ShowData; song: SongDto }> {
    const id = run.codes.id('song', code);
    const row = id
      ? await this.prisma.spaceSong.findUnique({
          where: { id },
          select: { id: true, spaceId: true },
        })
      : null;
    if (!row) throw new ToolError(`There is no song ${code} anymore.`);
    const show = await this.load(run, row.spaceId);
    const song = show.songById.get(row.id);
    if (!song) throw new ToolError(`There is no song ${code} anymore.`);
    return { show, song };
  }

  /** People by their codes; they must be in the show. */
  members(run: ToolRun, show: ShowData, codes: string[]): string[] {
    return codes.map((code) => {
      const id = run.codes.id('person', code);
      if (!id || run.names.isExcluded(id))
        throw new ToolError(`There is no person ${code}.`);
      if (!show.members.some((m) => m.id === id))
        throw new ToolError(
          `${code} is not in this show. A show admin can add them on the People page.`,
        );
      return id;
    });
  }

  clubRehearsals(
    workspaceId: string,
    range: { start: number; end: number },
  ): Promise<WarningContext['others']> {
    return clubRehearsals(this.prisma, workspaceId, range);
  }

  warningsFor(
    { access }: ShowData,
    warnings: RehearsalWarning[],
  ): Promise<RehearsalWarning[]> {
    return warningsFor(this.prisma, access, warnings);
  }

  /** When the people of a show are free. null = it is over, and only club admins may still see that. */
  async freeTime(
    run: ToolRun,
    show: ShowData,
    start: number,
    end: number,
  ): Promise<SpaceAvailabilityDto['members'] | null> {
    const range = {
      from: new Date(start).toISOString(),
      to: new Date(end).toISOString(),
    };
    try {
      const { members } = await this.availability.spaceSlots(
        run.ctx.viewer.userId,
        show.access.space.id,
        range,
      );
      return members;
    } catch (error) {
      if (error instanceof AppError && error.because.reason === 'show/over')
        return null;
      throw error;
    }
  }

  private async load(run: ToolRun, spaceId: string): Promise<ShowData> {
    const userId = run.ctx.viewer.userId;
    const access = await this.access.space(userId, spaceId);
    const songs = await this.songs.list(userId, spaceId);
    const members = await this.prisma.spaceMember.findMany({
      where: { spaceId },
      include: { member: { select: { capabilities: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const songById = new Map(songs.map((s) => [s.id, s]));
    const stored = parseLineup(access.space.lineup);
    return {
      access,
      songs,
      songById,
      lineup: pruneLineup(stored, new Set(songById.keys())),
      storedLineupMark: lineupMark(stored),
      partsBySongId: Object.fromEntries(songs.map((s) => [s.id, s.parts])),
      members: members.map((m) => ({
        id: m.memberId,
        capabilities: parseStringArray(m.member.capabilities),
      })),
    };
  }
}

/** "Sat 2026-12-26 19:00", or with an end "Sat 2026-12-26 19:00-21:00". */
export function dateFor(
  timeZone: string,
  start: string | number | Date,
  end?: string | number | Date,
): string {
  const from = zonedParts(new Date(start), timeZone);
  const day = `${WEEKDAYS[from.weekday]} ${from.ymd} ${from.hm}`;
  return end === undefined
    ? day
    : `${day}-${zonedParts(new Date(end), timeZone).hm}`;
}

/** Same letters, whatever the case or accents. */
export const sameText = (a: string, b: string): boolean =>
  normalizeText(a) === normalizeText(b);
