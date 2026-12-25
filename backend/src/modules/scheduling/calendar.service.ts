import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessService } from '../../common/access.service';
import { notFound } from '../../common/app-error';
import { answerOn, bringByOf, showDayOf } from '../../common/gear-list';
import type { GearRow } from '../../common/gear-list';
import {
  parseLineup,
  parseParts,
  parseStringArray,
} from '../../common/json-columns';
import { textsFor } from '../../common/texts';
import type { ServerTexts } from '../../common/texts';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import type { CalendarLinkDto, Meter } from '../../contracts/api';
import {
  DAY,
  HOUR,
  MINUTE,
  calledMemberIds,
  lineupSongIds,
  partsOfMember,
  tempoText,
} from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import type {
  Rehearsal,
  Space,
  SpaceSong,
} from '../../generated/prisma/client';
import { buildCalendar } from './calendar.ics';
import type { IcsEvent } from './calendar.ics';

const PAST_WINDOW_MS = 30 * DAY;
/** A show only has a start. */
const SHOW_LENGTH_MS = 3 * HOUR;
/** Everything has to be there by a time, so the entry begins with it. */
const BRING_LENGTH_MS = 15 * MINUTE;

@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async link(userId: string, workspaceId: string): Promise<CalendarLinkDto> {
    const { member } = await this.access.workspace(userId, workspaceId);
    return {
      url: member.calendarToken && this.feedUrl(member.calendarToken),
    };
  }

  /** Always a new address: the previous one stops working at once. */
  async createLink(
    userId: string,
    workspaceId: string,
  ): Promise<CalendarLinkDto> {
    const { member } = await this.access.workspace(userId, workspaceId);
    const token = randomBytes(32).toString('base64url');
    await this.prisma.member.update({
      where: { id: member.id },
      data: { calendarToken: token },
    });
    return { url: this.feedUrl(token) };
  }

  async removeLink(userId: string, workspaceId: string): Promise<void> {
    const { member } = await this.access.workspace(userId, workspaceId);
    await this.prisma.member.update({
      where: { id: member.id },
      data: { calendarToken: null },
    });
  }

  /** The token is the only key. It goes away with the member, so a removed person's address is a 404. */
  async feed(token: string): Promise<string> {
    const member = await this.prisma.member.findUnique({
      where: { calendarToken: token },
      include: { workspace: true, user: { select: { language: true } } },
    });
    if (!member) throw notFound();
    const t = textsFor(member.user?.language).calendar;

    const since = new Date(Date.now() - PAST_WINDOW_MS);
    const shows = await this.prisma.space.findMany({
      where: { members: { some: { memberId: member.id } } },
      include: {
        songs: true,
        rehearsals: {
          where: { startsAt: { gte: since } },
          orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        },
        gear: {
          where: { bringers: { some: { memberId: member.id } } },
          include: { bringers: { where: { memberId: member.id } } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
      },
      orderBy: [{ eventAt: 'asc' }, { id: 'asc' }],
    });
    const events = shows.flatMap((show) => {
      const page = `${this.env.APP_ORIGIN}/app/shows/${show.id}`;
      const rehearsals = rehearsalEvents(t, show, member.id, page);
      return show.eventAt >= since
        ? [
            ...rehearsals,
            ...gearEvents(t, show, member.workspace.timezone, page),
            showEvent(t, show, member.id, page),
          ]
        : rehearsals;
    });
    return buildCalendar(t.name(member.workspace.name), events);
  }

  private feedUrl(token: string): string {
    return `${this.env.APP_ORIGIN}/api/calendar/${token}.ics`;
  }
}

type Words = ServerTexts['calendar'];
type ShowRow = Space & {
  songs: SpaceSong[];
  rehearsals: Rehearsal[];
  /** Only what this member is down to bring, and only their own answer. */
  gear: GearRow[];
};

function rehearsalEvents(
  t: Words,
  show: ShowRow,
  memberId: string,
  page: string,
): IcsEvent[] {
  const partsBySongId = Object.fromEntries(
    show.songs.map((s) => [s.id, parseParts(s.parts)]),
  );
  return show.rehearsals.flatMap((r) => {
    const songIds = parseStringArray(r.songIds);
    // Only this member's own call matters, so nobody else in the show is looked up.
    const called = calledMemberIds(
      { fullCast: r.fullCast, songIds },
      partsBySongId,
      [memberId],
    );
    if (!called.includes(memberId)) return [];
    // The whole cast without a run order plays the lineup.
    const songs = songIds.length > 0 ? pickSongs(show, songIds) : lineup(show);
    return {
      id: r.id,
      sequence: r.version,
      modifiedAt: latest([r, show, ...songs]),
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      summary: t.rehearsal(show.name),
      location: r.location,
      description: paragraphs([
        mySongs(t, songs, memberId),
        r.note,
        `${page}/rehearsals`,
      ]),
    };
  });
}

function showEvent(
  t: Words,
  show: ShowRow,
  memberId: string,
  page: string,
): IcsEvent {
  const songs = lineup(show);
  return {
    id: show.id,
    sequence: show.version,
    modifiedAt: latest([show, ...songs]),
    startsAt: show.eventAt,
    endsAt: new Date(show.eventAt.getTime() + SHOW_LENGTH_MS),
    summary: t.show(show.name),
    location: show.venue,
    description: paragraphs([
      mySongs(t, songs, memberId),
      t.estimatedEnd,
      page,
    ]),
  };
}

/** One entry of its own when there is a time to bring things by. Not for what the member has said no to. */
function gearEvents(
  t: Words,
  show: ShowRow,
  timeZone: string,
  page: string,
): IcsEvent[] {
  const startsAt = bringByOf(show, timeZone);
  const showDay = showDayOf(show.eventAt, timeZone);
  const things = show.gear.filter(({ bringers }) =>
    bringers.some((person) => answerOn(showDay, person).answer !== 'no'),
  );
  if (!startsAt || things.length === 0) return [];
  const notes = things.filter(({ note }) => note);
  return [
    {
      id: `${show.id}-gear`,
      sequence: show.version,
      modifiedAt: show.updatedAt,
      startsAt,
      endsAt: new Date(startsAt.getTime() + BRING_LENGTH_MS),
      summary: t.bring({
        things: things.map(({ name }) => name),
        venue: show.venue,
      }),
      location: show.venue,
      description: paragraphs([
        notes.map(({ name, note }) => `- ${name}: ${note}`).join('\n'),
        `${page}/lineup/gear`,
      ]),
    },
  ];
}

function pickSongs(show: ShowRow, songIds: string[]): SpaceSong[] {
  return songIds.flatMap((id) => show.songs.find((s) => s.id === id) ?? []);
}

const lineup = (show: ShowRow): SpaceSong[] =>
  pickSongs(show, lineupSongIds(parseLineup(show.lineup)));

const latest = (rows: { updatedAt: Date }[]): Date =>
  new Date(Math.max(...rows.map((r) => r.updatedAt.getTime())));

const paragraphs = (blocks: string[]): string =>
  blocks.filter(Boolean).join('\n\n');

/** "- Tình Cờ: Vocals, Guitar (key Am → Bm, 92 BPM, 4/4)" for each song the member is on; '' when there is none. */
function mySongs(t: Words, songs: SpaceSong[], memberId: string): string {
  const lines = songs.flatMap((song) => {
    const parts = partsOfMember(parseParts(song.parts), memberId);
    if (parts.length === 0) return [];
    const keys = [...new Set([song.tone, song.toneChange])].filter(Boolean);
    const facts = [
      keys.length > 0 && t.key(keys.join(' → ')),
      tempoText({ tempo: song.tempo, meter: song.meter as Meter | null }),
    ].filter(Boolean);
    const how = facts.length > 0 ? ` (${facts.join(', ')})` : '';
    return `- ${song.title}: ${parts.join(', ')}${how}`;
  });
  return lines.length > 0 ? [t.yourSongs, ...lines].join('\n') : '';
}
