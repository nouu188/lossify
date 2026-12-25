import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import { listOf, loadGear, silentPeople } from '../../common/gear-list';
import type { GearList } from '../../common/gear-list';
import { parseStringArray } from '../../common/json-columns';
import { toSpaceSummary } from '../../common/mappers';
import { FREE_DAYS_AHEAD } from '../../contracts/api';
import type {
  ClubOverviewDto,
  OverviewRehearsalDto,
  OverviewShowDto,
  PersonRefDto,
} from '../../contracts/api';
import {
  DAY,
  MINUTE,
  byName,
  calledMemberIds,
  showNeeds,
} from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import { loadPolls } from '../scheduling/poll-loader';
import type { PollRow } from '../scheduling/poll-loader';
import { pollNow, toOverviewPoll } from '../scheduling/poll-mapper';
import type { PollNow } from '../scheduling/poll-mapper';
import { findClashes } from './clashes';
import type { CalledRehearsal } from './clashes';
import { visibleTo } from './insight-scope';
import type { Visible } from './insight-scope';
import { loadPeople } from './people';
import { countAnswers } from './rehearsal-answers';
import { countReadySongs, countSilent, songsPerPerson } from './song-counts';
import { lineupsOf, loadUpcomingShows } from './upcoming-shows';
import type { UpcomingShow } from './upcoming-shows';

const NEXT_REHEARSALS = 3;
const REPORTED_DAYS = 30;

interface PlannedRehearsal extends CalledRehearsal {
  location: string;
  fullCast: boolean;
  songIds: string[];
}
/** A rehearsal whose time is being chosen. null: it has no time yet. */
interface Choosing {
  poll: PollRow;
  rehearsal: PlannedRehearsal | null;
  current: PollNow;
}
interface Reply {
  memberId: string;
  reply: string;
}

/** What an admin has to look after, over all shows they may see. */
@Injectable()
export class OverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async overview(
    userId: string,
    workspaceId: string,
  ): Promise<ClubOverviewDto> {
    const access = await this.access.insights(userId, workspaceId);
    const visible = visibleTo(access);
    const { timezone } = access.workspace;
    const now = Date.now();
    const people = await loadPeople(this.prisma, visible);
    const shows = await loadUpcomingShows(this.prisma, visible, now, timezone);
    const rehearsals = await this.rehearsalsAhead(visible, shows, now);
    const plannedFor = (show: UpcomingShow) =>
      rehearsals.filter((r) => r.spaceId === show.space.id);
    const nextOf = (show: UpcomingShow) =>
      plannedFor(show).slice(0, NEXT_REHEARSALS);
    const replies = await this.repliesTo(shows.flatMap(nextOf));
    const polls = await loadPolls(this.prisma, {
      spaceId: { in: shows.map((show) => show.space.id) },
      state: { in: ['open', 'asked'] },
    });
    const gear = await loadGear(
      this.prisma,
      shows.map((show) => show.space.id),
    );
    const withFreeTime = await this.peopleWithFreeTime(visible, now);

    const refOf = new Map(
      people.map(({ memberId, name }): [string, PersonRefDto] => [
        memberId,
        { memberId, name },
      ]),
    );
    const refs = (memberIds: string[]) =>
      memberIds.flatMap((id) => refOf.get(id) ?? []).sort(byName);
    const joined = people.filter((p) => p.joinedAt);
    const inShows = new Set(
      shows.flatMap((show) => show.members.map((m) => m.memberId)),
    );
    const onSongs = songsPerPerson(lineupsOf(shows));
    const joinedWho = (test: (p: (typeof people)[number]) => boolean) =>
      refs(joined.filter(test).map((p) => p.memberId));

    return {
      scope: visible.scope,
      joined: joined.length,
      invited: people.length - joined.length,
      // Somebody who runs only some shows cannot know who is in no other.
      inNoShow: access.isAdmin
        ? joinedWho((p) => !inShows.has(p.memberId))
        : [],
      noSong: joinedWho((p) => !onSongs.has(p.memberId)),
      noParts: joinedWho((p) => p.capabilities.length === 0),
      shows: shows.map((show) => {
        const choosing = choosingIn(show, polls, plannedFor(show), now);
        const needs = showNeeds({
          lineup: show.lineup,
          songs: show.songs,
          members: refs(show.members.map((m) => m.memberId)),
          rehearsals: [...plannedFor(show), ...choosing.map(asPlanned)],
          withFreeTime,
          now,
        });
        return {
          space: toSpaceSummary(show.space, show.members, show.songs, {
            memberId: access.member.id,
            isWorkspaceAdmin: access.isAdmin,
          }),
          needPeople: needs.needPeople.length,
          incomplete: needs.incomplete.length,
          notRehearsed: needs.notRehearsed.length,
          readySongs: countReadySongs(show.lineupSongs),
          silent: countSilent(show.lineupSongs),
          noFreeTime: needs.noFreeTime,
          rehearsals: nextOf(show).map((rehearsal) =>
            toOverviewRehearsal(
              rehearsal,
              replies.get(rehearsal.id) ?? [],
              refs,
            ),
          ),
          polls: choosing.map(({ poll, rehearsal, current }) =>
            toOverviewPoll(poll, rehearsal, current, refs),
          ),
          gear: toOverviewGear(
            listOf({
              space: show.space,
              songs: show.lineupSongs,
              clubParts: parseStringArray(access.workspace.parts),
              rows: gear.get(show.space.id) ?? [],
              timeZone: timezone,
              now,
            }),
            refs,
          ),
        };
      }),
      // One that has begun cannot move any more.
      clashes: findClashes(
        rehearsals.filter((r) => r.startsAt.getTime() > now),
        refs,
      ),
      requests: access.isAdmin
        ? await this.prisma.joinRequest.count({
            where: { workspaceId, declinedAt: null },
          })
        : 0,
      reportedAnswers: access.isAdmin
        ? await this.reportedAnswers(workspaceId, now)
        : 0,
    };
  }

  private reportedAnswers(workspaceId: string, now: number): Promise<number> {
    return this.prisma.aiRun.count({
      where: {
        workspaceId,
        reportReason: { not: null },
        createdAt: { gte: new Date(now - REPORTED_DAYS * DAY) },
      },
    });
  }

  /** Of all these shows, soonest first, with the people they call. */
  private async rehearsalsAhead(
    visible: Visible,
    shows: UpcomingShow[],
    now: number,
  ): Promise<PlannedRehearsal[]> {
    const rows = await this.prisma.rehearsal.findMany({
      where: { space: visible.shows, endsAt: { gt: new Date(now) } },
      select: {
        id: true,
        spaceId: true,
        startsAt: true,
        endsAt: true,
        location: true,
        fullCast: true,
        songIds: true,
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    const callsOf = new Map(
      shows.map(({ space, members, songs }) => {
        const parts = Object.fromEntries(songs.map((s) => [s.id, s.parts]));
        const everybody = members.map((m) => m.memberId);
        return [
          space.id,
          (r: { fullCast: boolean; songIds: string[] }) =>
            calledMemberIds(r, parts, everybody),
        ];
      }),
    );
    return rows.flatMap((row) => {
      const songIds = parseStringArray(row.songIds);
      const called = callsOf.get(row.spaceId)?.({ ...row, songIds });
      // Without one it belongs to a show that is over.
      return called ? { ...row, songIds, called } : [];
    });
  }

  /** By rehearsal. The notes stay out: the overview only counts. */
  private async repliesTo(
    rehearsals: { id: string }[],
  ): Promise<Map<string, Reply[]>> {
    const rows = await this.prisma.rehearsalReply.findMany({
      where: { rehearsalId: { in: rehearsals.map((r) => r.id) } },
      select: { rehearsalId: true, memberId: true, reply: true },
    });
    const replies = new Map<string, Reply[]>(rehearsals.map((r) => [r.id, []]));
    for (const row of rows) replies.get(row.rehearsalId)?.push(row);
    return replies;
  }

  private async peopleWithFreeTime(
    visible: Visible,
    now: number,
  ): Promise<Set<string>> {
    const rows = await this.prisma.availabilitySlot.groupBy({
      by: ['memberId'],
      where: {
        member: visible.peopleToPlan,
        startsAt: { lt: new Date(now + FREE_DAYS_AHEAD * DAY) },
        endsAt: { gt: new Date(now) },
      },
    });
    return new Set(rows.map((r) => r.memberId));
  }
}

/** Of this show, with a time ahead, the soonest first. */
function choosingIn(
  show: UpcomingShow,
  polls: PollRow[],
  planned: PlannedRehearsal[],
  now: number,
): Choosing[] {
  const cast = {
    partsBySongId: Object.fromEntries(show.songs.map((s) => [s.id, s.parts])),
    titleOf: new Map(show.songs.map((s) => [s.id, s.title])),
    memberIds: show.members.map((m) => m.memberId),
  };
  return polls
    .filter((poll) => poll.spaceId === show.space.id)
    .flatMap((poll): Choosing[] => {
      const rehearsal = planned.find((r) => r.id === poll.rehearsalId) ?? null;
      // Its rehearsal is over.
      if (poll.rehearsalId && !rehearsal) return [];
      const current = pollNow(poll, rehearsal, cast, now);
      if (!current || current.times.length === 0) return [];
      return [{ poll, rehearsal, current }];
    })
    .sort((a, b) => firstStart(a) - firstStart(b));
}

const firstStart = ({ current }: Choosing) =>
  current.times[0].startsAt.getTime();

/** For showNeeds: it ends at the end of its last time. */
const asPlanned = ({
  current: { times, minutes, fullCast, songIds },
}: Choosing) => ({
  endsAt: new Date(
    times[times.length - 1].startsAt.getTime() + minutes * MINUTE,
  ),
  fullCast,
  songIds,
});

function toOverviewRehearsal(
  rehearsal: PlannedRehearsal,
  replies: Reply[],
  refs: (memberIds: string[]) => PersonRefDto[],
): OverviewRehearsalDto {
  const { waiting, ...answers } = countAnswers(rehearsal.called, replies);
  return {
    id: rehearsal.id,
    startsAt: rehearsal.startsAt.toISOString(),
    endsAt: rehearsal.endsAt.toISOString(),
    location: rehearsal.location,
    called: rehearsal.called.length,
    ...answers,
    waitingFor: refs(waiting),
  };
}

const toOverviewGear = (
  list: GearList,
  refs: (memberIds: string[]) => PersonRefDto[],
): OverviewShowDto['gear'] => ({
  bringBy: list.bringBy?.toISOString() ?? null,
  things: list.things.length,
  here: list.things.filter((thing) => thing.isHere).length,
  nobody: list.things.filter((thing) => thing.isOpen).map(({ name }) => name),
  silent: refs(silentPeople(list)),
});
