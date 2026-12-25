import { Injectable } from '@nestjs/common';
import type {
  RehearsalDto,
  RehearsalPollDto,
  SongDto,
} from '../../contracts/api';
import {
  DAY,
  calledMemberIds,
  countReadiness,
  lineupNumbers,
  lineupSongIds,
  longVoiceRuns,
  rankWindows,
  rehearsedSongIds,
  sameKeyRuns,
  showPhase,
  todayYmd,
  zonedToInstant,
} from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import { songsMatching } from '../music/song-filter';
import { HomeService, readinessOf } from '../scheduling/home.service';
import type { MySong } from '../scheduling/home.service';
import { RehearsalPollsService } from '../scheduling/rehearsal-polls.service';
import { RehearsalsService } from '../scheduling/rehearsals.service';
import { AiLookupService, ToolError, dateFor } from './ai-lookup.service';
import type { ShowData, ToolRun } from './ai-lookup.service';
import type { ToolInput } from './ai-prompt';

/** More than any real show has; keeps one answer from reading a whole database. */
const MAX = { songs: 80, ideas: 40, people: 80, shows: 10, rehearsals: 10 };
const FREE_TIME_DAYS = 14;

const length = (seconds: number | null): string | undefined =>
  seconds === null
    ? undefined
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const tempoFacts = (song: { tempo: number | null; meter: string | null }) => ({
  tempo: song.tempo ?? undefined,
  timeSignature: song.meter ?? undefined,
});

/** The tools that only look. Links, notes, emails, pictures and raw free time are never part of a result. */
@Injectable()
export class AiReadToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookup: AiLookupService,
    private readonly home: HomeService,
    private readonly rehearsals: RehearsalsService,
    private readonly polls: RehearsalPollsService,
  ) {}

  async getShow(run: ToolRun, input: ToolInput<'get_show'>) {
    const show = await this.lookup.show(run, input.show);
    const { space, canManage } = show.access;
    const numbers = lineupNumbers(show.lineup);
    const inLineup = new Set(lineupSongIds(show.lineup));
    const listed = show.members.filter((m) => !run.names.isExcluded(m.id));
    const others = (await this.lookup.visibleShows(run)).filter(
      (s) => s.id !== space.id,
    );
    return {
      ...this.showHead(run, show),
      place: run.names.hideNames(space.venue) || undefined,
      personIsShowAdmin: canManage,
      sections: show.lineup.map((section) => ({
        name: run.names.escapeCodes(section.name),
        songs: section.songIds.slice(0, MAX.songs).map((id) => ({
          number: numbers[id],
          ...this.songFacts(run, show.songById.get(id) as SongDto),
        })),
      })),
      ideas: show.songs
        .filter((s) => !inLineup.has(s.id))
        .slice(0, MAX.ideas)
        .map((s) => ({
          ...this.songFacts(run, s),
          likes: s.takes.filter((t) => t.liked).length,
        })),
      people: listed.slice(0, MAX.people).map((m) => ({
        person: run.names.label(m.id),
        canPlay: m.capabilities.map((c) => run.names.escapeCodes(c)),
      })),
      peopleWhoOptedOut: show.members.length - listed.length,
      otherShows: others.slice(-MAX.shows).map((s) => ({
        ...this.showRef(run, s),
        date: dateFor(run.workspace.timezone, s.eventAt),
      })),
    };
  }

  async getMySchedule(run: ToolRun) {
    if (run.names.isExcluded(run.member.id)) {
      throw new ToolError(
        'The person asked to be left out of AI, so their parts are not shared here. They find them on Home, and can change the choice in the AI settings.',
      );
    }
    const mine = await this.home.schedule(
      run.ctx.viewer.userId,
      run.workspace.id,
    );
    const tz = run.workspace.timezone;
    return {
      person: run.names.label(run.member.id),
      shows: mine.shows.map(({ space, songs, nextRehearsals, polls }) => ({
        ...this.showRef(run, space),
        date: dateFor(tz, space.eventAt),
        mySongs: songs.map(({ song: s, number, myParts }) => ({
          ...this.songRef(run, s),
          number,
          artist: run.names.escapeCodes(s.artist) || undefined,
          key: s.tone ?? undefined,
          keyChange: s.toneChange ?? undefined,
          recordingKey: s.recordingTone ?? undefined,
          length: length(s.durationSec),
          myParts: myParts.map((name) => run.names.escapeCodes(name)),
          iSaidIAm: readinessOf(s) ?? 'nothing yet',
        })),
        myNextRehearsals: nextRehearsals.map((r) => ({
          rehearsal: run.codes.of('rehearsal', r.id),
          when: dateFor(tz, r.startsAt, r.endsAt),
          place: run.names.hideNames(r.location),
          wholeCast: r.fullCast,
          mySongsThere: this.titlesOf(run, songs, r.songIds),
          myAnswer:
            r.replies.find((x) => x.memberId === run.member.id)?.reply ??
            'none yet',
        })),
        choosingTime: polls.map((poll) => ({
          mySongsThere: this.titlesOf(run, songs, poll.songIds),
          ...this.timesToChoose(run, poll),
        })),
      })),
      markedFreeTimeInTheNextTwoWeeks: mine.hasUpcomingAvailability,
    };
  }

  async listRehearsals(run: ToolRun, input: ToolInput<'list_rehearsals'>) {
    const show = await this.lookup.show(run, input.show);
    const { id: spaceId } = show.access.space;
    const all = await this.rehearsals.list(run.ctx.viewer.userId, spaceId);
    const choosing = input.past ? [] : await this.choosing(run, spaceId);
    const over = (r: RehearsalDto) => Date.parse(r.endsAt) <= Date.now();
    const wanted = input.past
      ? all.filter(over).slice(-MAX.rehearsals)
      : all.filter((r) => !over(r)).slice(0, MAX.rehearsals);
    const people = (ids: string[]) =>
      ids
        .filter((id) => !run.names.isExcluded(id))
        .map((id) => run.names.label(id));
    // Everyone else gets only their own answer from the service. Say so, or it reads as if nobody replied.
    const me = run.member.id;
    const ownAnswer = (r: RehearsalDto) =>
      run.names.isExcluded(me) || !r.calledMemberIds.includes(me)
        ? {}
        : { answerOfThePersonAsking: r.replies[0]?.reply ?? 'none yet' };
    return {
      ...this.showHead(run, show),
      rehearsals: wanted.map((r) => {
        const answered = (reply: string) =>
          people(
            r.replies.filter((x) => x.reply === reply).map((x) => x.memberId),
          );
        const called = people(r.calledMemberIds);
        return {
          rehearsal: run.codes.of('rehearsal', r.id),
          when: dateFor(run.workspace.timezone, r.startsAt, r.endsAt),
          place: run.names.hideNames(r.location),
          wholeCast: r.fullCast,
          songs: this.songRefs(run, show, r.songIds),
          called,
          calledWhoOptedOut: r.calledMemberIds.length - called.length,
          ...(show.access.canManage
            ? {
                answers: {
                  yes: answered('yes'),
                  late: answered('late'),
                  no: answered('no'),
                },
              }
            : ownAnswer(r)),
        };
      }),
      choosingTime: choosing.map((poll) => ({
        songs: this.songRefs(run, show, poll.songIds),
        ...this.timesToChoose(run, poll),
      })),
      placesUsedBefore: [
        ...new Set(all.map((r) => run.names.hideNames(r.location)).reverse()),
      ].slice(0, 5),
    };
  }

  async findTimes(run: ToolRun, input: ToolInput<'find_times'>) {
    const show = await this.lookup.show(run, input.show);
    const tz = run.workspace.timezone;
    const fromYmd = input.from ?? todayYmd(tz);
    const days = input.days ?? FREE_TIME_DAYS;
    const start = zonedToInstant(fromYmd, '00:00', tz).getTime();
    const range = { start, end: start + (days + 1) * DAY };
    // Checks that the person is a show admin.
    const members = await this.lookup.freeTime(
      run,
      show,
      range.start,
      range.end,
    );
    if (!members)
      throw new ToolError(
        'This show is over. Only a club admin can still see when its people are free.',
      );

    const wanted = input.people
      ? this.lookup.members(run, show, input.people)
      : calledMemberIds(
          {
            fullCast: !input.songs?.length,
            songIds: this.songIds(run, show, input.songs),
          },
          show.partsBySongId,
          show.members.map((m) => m.id),
        );
    const needed = wanted.filter((id) => !run.names.isExcluded(id));
    if (needed.length === 0) {
      throw new ToolError(
        'Nobody to look for: no one is on a part of these songs yet, or they opted out.',
      );
    }
    const rehearsals = await this.lookup.clubRehearsals(
      run.workspace.id,
      range,
    );
    // Nobody rehearses during or after the show, unless it is over or the person asked about later days.
    const showAt = show.access.space.eventAt.getTime();
    const showAhead = showAt > Math.max(start, Date.now());
    const windows = rankWindows({
      people: members
        .filter((m) => needed.includes(m.memberId))
        .map((m) => ({
          memberId: m.memberId,
          slots: m.slots.map((s) => ({
            start: Date.parse(s.startsAt),
            end: Date.parse(s.endsAt),
          })),
        })),
      fromYmd,
      days,
      durationMinutes: input.minutes,
      timeZone: tz,
      dayStartHm: input.earliest,
      dayEndHm: input.latest,
      busy: [
        ...rehearsals,
        ...(showAhead
          ? [{ start: showAt, end: range.end, calledMemberIds: needed }]
          : []),
      ].flatMap(({ start, end, calledMemberIds }) =>
        calledMemberIds.map((memberId) => ({ memberId, start, end })),
      ),
      notBefore: Date.now(),
      limit: 5,
    });
    return {
      ...this.showHead(run, show),
      minutes: input.minutes,
      peopleNeeded: needed.length,
      neededWhoOptedOut: wanted.length - needed.length,
      bestTimes: windows.map((w) => ({
        when: dateFor(tz, w.start, w.end),
        free: w.availableIds.length,
        missing: w.missingIds.map((id) => run.names.label(id)),
      })),
      ...(windows.length === 0
        ? { note: 'Nobody marked free time that fits on these days.' }
        : {}),
    };
  }

  async checkShow(run: ToolRun, input: ToolInput<'check_show'>) {
    const show = await this.lookup.show(run, input.show);
    const { space, canManage } = show.access;
    const lineupIds = lineupSongIds(show.lineup);
    const lineup = lineupIds.map((id) => show.songById.get(id) as SongDto);
    const ref = (s: SongDto) => this.songRef(run, s);
    const upcoming = (
      await this.rehearsals.list(run.ctx.viewer.userId, space.id)
    ).filter((r) => Date.parse(r.endsAt) > Date.now());
    const choosing = await this.choosing(run, space.id);
    const planned = new Set(
      [...upcoming, ...choosing].flatMap((r) => rehearsedSongIds(r, lineupIds)),
    );

    return {
      ...this.showHead(run, show),
      songsInLineup: lineup.length,
      songsWithoutParts: lineup.filter((s) => s.parts.length === 0).map(ref),
      partsNobodyIsOn: lineup.flatMap((s) =>
        s.parts
          .filter((p) => p.memberIds.length === 0)
          .map((p) => ({ ...ref(s), part: run.names.escapeCodes(p.name) })),
      ),
      songsWithoutKey: lineup.filter((s) => !s.tone).map(ref),
      songsWithoutRecording: lineup.filter((s) => !s.recordingUrl).map(ref),
      songsNotInAnUpcomingRehearsal: lineup
        .filter((s) => !planned.has(s.id))
        .map(ref),
      upcomingWholeCastRehearsals: upcoming.filter((r) => r.fullCast).length,
      singManySongsInARow: longVoiceRuns(show.lineup, show.partsBySongId)
        .filter((r) => !run.names.isExcluded(r.memberId))
        .map((r) => ({
          person: run.names.label(r.memberId),
          songs: this.songRefs(run, show, r.songIds),
        })),
      sameKeyInARow: sameKeyRuns(lineup).map((r) => ({
        key: r.tone,
        songs: this.songRefs(run, show, r.songIds),
      })),
      howReadyPeopleSaidTheyAre: lineup
        .filter((s) => s.parts.some((p) => p.memberIds.length > 0))
        .map((s) => ({ ...ref(s), ...this.readiness(run, s) })),
      ...(canManage
        ? { peopleWithoutFreeTime: await this.withoutFreeTime(run, show) }
        : {}),
    };
  }

  async searchSongs(run: ToolRun, input: ToolInput<'search_songs'>) {
    const shows = await this.lookup.visibleShows(run);
    const names = new Map(shows.map((s) => [s.id, s.name]));
    const rows = await this.prisma.spaceSong.findMany({
      where: {
        spaceId: { in: [...names.keys()] },
        ...songsMatching(run.names.showNames(input.query)),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 10,
    });
    return {
      songs: rows.map((s) => ({
        ...this.songRef(run, s),
        artist: run.names.escapeCodes(s.artist) || undefined,
        show: run.codes.of('show', s.spaceId),
        showName: run.names.escapeCodes(names.get(s.spaceId) as string),
        key: s.tone ?? undefined,
        ...tempoFacts(s),
        length: length(s.durationSec),
        hasRecording: s.recordingUrl !== null,
      })),
    };
  }

  private titlesOf(run: ToolRun, mine: MySong[], songIds: string[]) {
    return mine
      .filter(({ song }) => songIds.includes(song.id))
      .map(({ song }) => run.names.escapeCodes(song.title));
  }

  /** Rehearsals of a show without a time yet. One whose times have all passed is planned no more. */
  private async choosing(run: ToolRun, spaceId: string) {
    const polls = await this.polls.list(run.ctx.viewer.userId, spaceId);
    return polls.filter((poll) => poll.times.length > 0);
  }

  /** Never who has answered what, not even how many: only whether the person asking has. */
  private timesToChoose(run: ToolRun, poll: RehearsalPollDto) {
    const me = run.member.id;
    const { timezone } = run.workspace;
    const answered = poll.times.filter((time) =>
      time.answers.some((answer) => answer.memberId === me),
    ).length;
    const isAsked =
      poll.calledMemberIds.includes(me) && !run.names.isExcluded(me);
    return {
      wholeCast: poll.fullCast,
      place: run.names.hideNames(poll.location) || undefined,
      times: poll.times.map((t) => dateFor(timezone, t.startsAt, t.endsAt)),
      answerBy: poll.answerBy,
      ...(isAsked && {
        iAnswered:
          answered === poll.times.length
            ? 'all times'
            : answered > 0
              ? 'some times'
              : 'none yet',
      }),
    };
  }

  private showRef(run: ToolRun, show: { id: string; name: string }) {
    return {
      show: run.codes.of('show', show.id),
      name: run.names.escapeCodes(show.name),
    };
  }

  private songRef(run: ToolRun, song: { id: string; title: string }) {
    return {
      song: run.codes.of('song', song.id),
      title: run.names.escapeCodes(song.title),
    };
  }

  private songRefs(run: ToolRun, show: ShowData, ids: string[]) {
    return ids
      .flatMap((id) => show.songById.get(id) ?? [])
      .map((song) => this.songRef(run, song));
  }

  private showHead(run: ToolRun, show: ShowData) {
    const { space } = show.access;
    const tz = run.workspace.timezone;
    return {
      ...this.showRef(run, space),
      date: dateFor(tz, space.eventAt),
      phase: showPhase(space.eventAt.getTime(), Date.now(), tz),
    };
  }

  private songFacts(run: ToolRun, s: SongDto) {
    return {
      ...this.songRef(run, s),
      artist: run.names.escapeCodes(s.artist) || undefined,
      key: s.tone ?? undefined,
      keyChange: s.toneChange ?? undefined,
      recordingKey: s.recordingTone ?? undefined,
      ...tempoFacts(s),
      length: length(s.durationSec),
      parts: s.parts.map((p) => ({
        part: run.names.escapeCodes(p.name),
        people: p.memberIds.map((id) => run.names.label(id)),
      })),
      keysThatSuit: s.takes
        .filter((t) => t.tone !== null && !run.names.isExcluded(t.memberId))
        .map((t) => ({ person: run.names.label(t.memberId), key: t.tone })),
    };
  }

  private songIds(run: ToolRun, show: ShowData, codes: string[] = []) {
    return codes.map((code) => {
      const id = run.codes.id('song', code);
      if (!id || !show.songById.has(id))
        throw new ToolError(`${code} is not a song of this show.`);
      return id;
    });
  }

  /** Counts only, and without people who opted out. */
  private readiness(run: ToolRun, song: SongDto) {
    const parts = song.parts.map((p) => ({
      ...p,
      memberIds: p.memberIds.filter((id) => !run.names.isExcluded(id)),
    }));
    const { ready, nearly, learning, unknown } = countReadiness({
      parts,
      takes: song.takes,
    });
    return { ready, nearly, learning, saidNothing: unknown };
  }

  /** People on a lineup song who marked no free time in the next two weeks. undefined = not theirs to see. */
  private async withoutFreeTime(
    run: ToolRun,
    show: ShowData,
  ): Promise<string[] | undefined> {
    const now = Date.now();
    const members = await this.lookup.freeTime(
      run,
      show,
      now,
      now + FREE_TIME_DAYS * DAY,
    );
    const needed = calledMemberIds(
      { fullCast: false, songIds: lineupSongIds(show.lineup) },
      show.partsBySongId,
      [],
    );
    return members
      ?.filter((m) => m.slots.length === 0 && needed.includes(m.memberId))
      .filter((m) => !run.names.isExcluded(m.memberId))
      .map((m) => run.names.label(m.memberId));
  }
}
