import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import { parseStringArray } from '../../common/json-columns';
import { AI_LIMITS, FREE_DAYS_AHEAD } from '../../contracts/api';
import type {
  ClubStatsDto,
  StatsFreeTimeDto,
  StatsJoinedBinDto,
  StatsLoadDto,
  StatsRange,
  StatsReadinessDto,
  StatsRehearsalBinDto,
} from '../../contracts/api';
import type { AiOutcome } from '../../contracts/ai';
import { DAY, byName, calledMemberIds } from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import type { Workspace } from '../../generated/prisma/client';
import { AiSettingsService } from '../ai/ai-settings.service';
import { loadCallContext } from '../scheduling/rehearsals.service';
import { freeTime } from './free-time';
import { visibleTo } from './insight-scope';
import type { Visible } from './insight-scope';
import { loadPeople } from './people';
import type { Person } from './people';
import { countAnswers } from './rehearsal-answers';
import { partsNeeded, songsPerPerson, sumReadiness } from './song-counts';
import { sortIntoBins, timeBins } from './time-bins';
import type { Bin } from './time-bins';
import { lineupsOf, loadUpcomingShows } from './upcoming-shows';
import type { UpcomingShow } from './upcoming-shows';

/** The numbers behind the charts. They help to plan; nothing here grades a person. */
@Injectable()
export class StatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly ai: AiSettingsService,
  ) {}

  async stats(
    userId: string,
    workspaceId: string,
    range: StatsRange,
  ): Promise<ClubStatsDto> {
    const access = await this.access.insights(userId, workspaceId);
    const visible = visibleTo(access);
    const { workspace, isAdmin } = access;
    const tz = workspace.timezone;
    const now = Date.now();
    const people = await loadPeople(this.prisma, visible);
    const joined = people.filter((p) => p.joinedAt);
    const shows = await loadUpcomingShows(this.prisma, visible, now, tz);
    const lineups = lineupsOf(shows);
    const load = songsPerPerson(lineups);
    const bins = timeBins(range, now, tz);
    return {
      scope: visible.scope,
      range,
      members: joined.length,
      readiness: readinessPerShow(shows),
      freeTime: await this.freeTime(visible, now, tz),
      parts: partsNeeded(
        lineups,
        parseStringArray(workspace.parts),
        joined.map((p) => p.capabilities),
      ),
      load: loadPerPerson(load, people),
      withoutSong: joined.filter((p) => !load.has(p.memberId)).length,
      rehearsals: await this.rehearsals(visible, bins, now),
      joined: isAdmin ? joinedPerBin(bins, joined) : null,
      ai: isAdmin ? await this.aiUse(workspace, bins, now) : null,
    };
  }

  private async freeTime(
    visible: Visible,
    now: number,
    tz: string,
  ): Promise<StatsFreeTimeDto> {
    const blocks = await this.prisma.availabilitySlot.findMany({
      where: {
        member: visible.peopleToPlan,
        // A day more than is counted: two weeks are an hour longer when the clock goes back.
        startsAt: { lt: new Date(now + (FREE_DAYS_AHEAD + 1) * DAY) },
        endsAt: { gt: new Date(now) },
      },
      select: { memberId: true, startsAt: true, endsAt: true },
    });
    const booked = await this.prisma.rehearsal.findMany({
      where: { space: visible.shows, endsAt: { gt: new Date(now) } },
      select: { startsAt: true, endsAt: true },
    });
    const people = await this.prisma.member.count({
      where: { ...visible.peopleToPlan, userId: { not: null } },
    });
    return { people, ...freeTime(blocks, booked, now, tz) };
  }

  /** Rehearsals that are over, also those of past shows. */
  private async rehearsals(
    visible: Visible,
    bins: Bin[],
    now: number,
  ): Promise<StatsRehearsalBinDto[]> {
    const over = {
      space: visible.shows,
      startsAt: { gte: new Date(bins[0].start) },
      endsAt: { lte: new Date(now) },
    };
    const rehearsals = await this.prisma.rehearsal.findMany({
      where: over,
      select: {
        id: true,
        spaceId: true,
        startsAt: true,
        fullCast: true,
        songIds: true,
      },
    });
    const replies = await this.prisma.rehearsalReply.findMany({
      where: { rehearsal: over },
      select: { rehearsalId: true, memberId: true, reply: true },
    });
    const repliesTo = new Map(
      rehearsals.map((r): [string, typeof replies] => [r.id, []]),
    );
    for (const reply of replies) repliesTo.get(reply.rehearsalId)?.push(reply);
    const cast = await loadCallContext(this.prisma, [
      ...new Set(rehearsals.map((r) => r.spaceId)),
    ]);

    const sorted = sortIntoBins(bins, rehearsals, (r) => r.startsAt);
    return bins.map(({ from }, i) => {
      const sum = { yes: 0, late: 0, no: 0, silent: 0 };
      for (const rehearsal of sorted[i]) {
        const called = calledMemberIds(
          {
            fullCast: rehearsal.fullCast,
            songIds: parseStringArray(rehearsal.songIds),
          },
          cast.partsBySongId,
          cast.membersBySpace.get(rehearsal.spaceId) ?? [],
        );
        const answers = countAnswers(called, repliesTo.get(rehearsal.id) ?? []);
        sum.yes += answers.yes;
        sum.late += answers.late;
        sum.no += answers.no;
        sum.silent += answers.waiting.length;
      }
      return { from, rehearsals: sorted[i].length, ...sum };
    });
  }

  /** How much, never who or what. */
  private async aiUse(
    workspace: Workspace,
    bins: Bin[],
    now: number,
  ): Promise<ClubStatsDto['ai']> {
    if (!workspace.aiEnabled || !workspace.aiAllowed) return null;
    // Older rows are deleted: a bin that lost some of them would look like less use than there was.
    const kept = bins.filter(
      (bin) => bin.start >= now - AI_LIMITS.auditDays * DAY,
    );
    const runs = await this.prisma.aiRun.findMany({
      where: {
        workspaceId: workspace.id,
        createdAt: { gte: new Date(kept[0].start) },
        // Not answered because the provider was full or out of credit. The daily limit leaves them out too.
        outcome: { notIn: ['busy', 'spend-limit'] satisfies AiOutcome[] },
      },
      select: { memberId: true, createdAt: true },
    });
    const sorted = sortIntoBins(kept, runs, (run) => run.createdAt);
    return {
      bins: kept.map(({ from }, i) => ({ from, messages: sorted[i].length })),
      people: new Set(runs.flatMap((run) => run.memberId ?? [])).size,
      monthShare: await this.ai.shareOfMonth(workspace.id),
    };
  }
}

function readinessPerShow(shows: UpcomingShow[]): StatsReadinessDto[] {
  return shows.flatMap(({ space, lineupSongs }) => {
    const count = sumReadiness(lineupSongs);
    const people = count.ready + count.nearly + count.learning + count.unsaid;
    if (people === 0) return [];
    const eventAt = space.eventAt.toISOString();
    return { spaceId: space.id, name: space.name, eventAt, ...count };
  });
}

function loadPerPerson(
  load: ReturnType<typeof songsPerPerson>,
  people: Person[],
): StatsLoadDto[] {
  return people
    .flatMap(({ memberId, name, avatarUrl }) => {
      const count = load.get(memberId);
      return count ? { memberId, name, avatarUrl, ...count } : [];
    })
    .sort(
      (a, b) =>
        b.songs - a.songs || b.shows.length - a.shows.length || byName(a, b),
    );
}

/** Only people who are still in the club: who left is not kept. */
function joinedPerBin(bins: Bin[], joined: Person[]): StatsJoinedBinDto[] {
  const times = joined.map((p) => p.joinedAt!.getTime());
  return bins.map(({ from, start, end }) => {
    const total = times.filter((t) => t < end).length;
    return {
      from,
      joined: total - times.filter((t) => t < start).length,
      total,
    };
  });
}
