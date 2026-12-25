import { parseStringArray } from '../../common/json-columns';
import { toWriter } from '../../common/mappers';
import type { ShowViewer } from '../../common/mappers';
import { LIMITS } from '../../contracts/api';
import type {
  OverviewPollDto,
  PersonRefDto,
  PollAnswerDto,
  PollTimeDto,
  RehearsalPollDto,
  RehearsalReply,
  SongPart,
} from '../../contracts/api';
import {
  MINUTE,
  byName,
  calledMemberIds,
  nobodyMissing,
  overlaps,
} from '../../contracts/logic';
import type { Interval } from '../../contracts/logic';
import type { PollAnswer, Rehearsal } from '../../generated/prisma/client';
import type { PollRow, PollTimeRow } from './poll-loader';

/*
 * Who reads what while the time of a rehearsal is being chosen. Nothing else turns these rows into an answer of the API.
 * SECURITY.md says it in words, under "Only what you need to see".
 */

/** What decides who is needed, for one show. */
export interface Cast {
  partsBySongId: Record<string, SongPart[]>;
  titleOf: ReadonlyMap<string, string>;
  /** Everybody in the show. */
  memberIds: string[];
}

/** A rehearsal that is set and needs the reader, in any show of the club. */
export interface OwnRehearsal extends Interval {
  id: string;
  show: string;
}

export interface PollReader extends ShowViewer {
  own: OwnRehearsal[];
  /** Of everybody in these polls (poll-loader.namesIn). */
  names: ReadonlyMap<string, string>;
  now: number;
}

/** All that can be ahead at once. A time stays when whoever suggested it leaves the club, and is the show's then. */
export const TIMES_MAX = LIMITS.timesPerPoll + LIMITS.suggestionsPerPoll;

type SetTime = Pick<Rehearsal, 'startsAt' | 'endsAt' | 'fullCast' | 'songIds'>;
/** The rehearsal of a poll that has one. */
export type SetRehearsal = SetTime &
  Pick<Rehearsal, 'id' | 'location' | 'note' | 'version'>;

const answerOf = (
  time: PollTimeRow,
  memberId: string,
): PollAnswer | undefined => time.answers.find((a) => a.memberId === memberId);

const saidYes = (time: PollTimeRow, memberId: string): boolean =>
  answerOf(time, memberId)?.reply === 'yes';

/**
 * What counts now: the songs and the length of its rehearsal when there is one, the people needed today, the times ahead, soonest
 * first, with only their answers. null: it is over, because the rehearsal has begun or no wish is left.
 */
export function pollNow(
  poll: PollRow,
  rehearsal: SetTime | null,
  cast: Cast,
  now: number,
) {
  if (rehearsal && rehearsal.startsAt.getTime() <= now) return null;
  const { fullCast } = rehearsal ?? poll;
  const songIds = parseStringArray((rehearsal ?? poll).songIds);
  const minutes = rehearsal
    ? (rehearsal.endsAt.getTime() - rehearsal.startsAt.getTime()) / MINUTE
    : poll.minutes;
  const called = calledMemberIds(
    { fullCast, songIds },
    cast.partsBySongId,
    cast.memberIds,
  );
  const isCalled = new Set(called);
  const isOpen = poll.state === 'open';
  const times = poll.times
    .filter((time) => time.startsAt.getTime() > now)
    .map((time) => ({
      ...time,
      answers: time.answers.filter(
        (a) => isCalled.has(a.memberId) && (isOpen || a.reply === 'yes'),
      ),
    }))
    // A wish is there for as long as somebody needed wants it.
    .filter((time) => isOpen || time.answers.length > 0);
  if (!isOpen && times.length === 0) return null;
  return {
    isOpen,
    times,
    called,
    minutes,
    fullCast,
    songIds,
    firstSong: fullCast ? null : (cast.titleOf.get(songIds[0]) ?? null),
    /** Without songs nobody is needed, and there is nothing to rehearse. */
    hasSongs: fullCast || songIds.length > 0,
  };
}

export type PollNow = NonNullable<ReturnType<typeof pollNow>>;

/**
 * null: there is nothing in it for this reader. When all times of an open one have passed, only whoever runs it still gets it.
 */
export function toPollDto(
  poll: PollRow,
  rehearsal: SetRehearsal | null,
  cast: Cast,
  { memberId, canManage, own, names, now }: PollReader,
): RehearsalPollDto | null {
  const current = pollNow(poll, rehearsal, cast, now);
  if (!current) return null;
  const { isOpen, called, minutes, hasSongs } = current;
  const { location, note, version } = rehearsal ?? poll;
  const isNeeded = called.includes(memberId);
  // Another time for a rehearsal that is set is between whoever suggests it and whoever runs it.
  const times = current.times.filter(
    (time) => isOpen || canManage || saidYes(time, memberId),
  );
  if (times.length === 0 && !canManage) return null;

  const suggested = times.filter((time) => time.suggestedById !== null);
  const mine = suggested.filter((time) => time.suggestedById === memberId);
  const hasRoom = canManage
    ? times.length - suggested.length < LIMITS.timesPerPoll
    : isNeeded &&
      times.length < TIMES_MAX &&
      suggested.length < LIMITS.suggestionsPerPoll &&
      mine.length < LIMITS.suggestionsPerMember;

  const nameOf = (id: string) => names.get(id) ?? '';
  // Two people can wish for the same time, and only whoever runs it reads that. While everybody is asked it also says who can
  // come then: that is for the people needed, and about people needed.
  const suggesterOf = ({ suggestedById }: PollTimeRow) => {
    if (suggestedById === memberId) return memberId;
    if (canManage || (isOpen && isNeeded))
      return called.find((id) => id === suggestedById) ?? null;
    return isOpen ? null : memberId;
  };
  const canSee = (answer: PollAnswer) =>
    canManage ||
    (isNeeded &&
      (answer.memberId === memberId || (isOpen && answer.reply === 'yes')));
  const toAnswer = (answer: PollAnswer): PollAnswerDto => ({
    memberId: answer.memberId,
    name: nameOf(answer.memberId),
    reply: answer.reply as RehearsalReply,
    setBy:
      canManage || answer.memberId === memberId
        ? toWriter(answer.setById, answer.setByName)
        : null,
  });
  const canSet = (time: PollTimeRow) => {
    if (!hasSongs) return false;
    if (canManage) return poll.state !== 'kept';
    return (
      isOpen &&
      isNeeded &&
      time.suggestedById === null &&
      location !== '' &&
      nobodyMissing(called, said(time))
    );
  };
  const canRemove = (time: PollTimeRow) => {
    if (poll.state === 'asked') return saidYes(time, memberId);
    if (!isOpen || times.length === 1) return false;
    return (
      canManage ||
      (mine.includes(time) &&
        time.answers.every((answer) => answer.memberId === memberId))
    );
  };

  return {
    id: poll.id,
    spaceId: poll.spaceId,
    state: poll.state as RehearsalPollDto['state'],
    canManage,
    minutes,
    minutesBefore: poll.minutesBefore,
    note,
    location,
    fullCast: current.fullCast,
    songIds: current.songIds,
    calledMemberIds: called,
    firstSong: current.firstSong,
    answerBy: poll.answerBy,
    times: times.map((time): PollTimeDto => {
      const start = time.startsAt.getTime();
      const span = { start, end: start + minutes * MINUTE };
      const suggester = suggesterOf(time);
      const clash = own.find(
        (r) => r.id !== rehearsal?.id && overlaps(r, span),
      );
      return {
        id: time.id,
        startsAt: new Date(span.start).toISOString(),
        endsAt: new Date(span.end).toISOString(),
        suggestedBy: suggester
          ? { memberId: suggester, name: nameOf(suggester) }
          : null,
        answers: time.answers.filter(canSee).map(toAnswer).sort(byName),
        counts:
          isOpen && (canManage || isNeeded) ? countOf(time, called) : null,
        canSet: canSet(time),
        canRemove: canRemove(time),
        clash: isNeeded && clash ? clash.show : null,
      };
    }),
    canAddTime: isOpen && hasRoom,
    version,
  };
}

/** The part of RehearsalDto about other times. `row`: its poll, if it has one. */
export function otherTimes(
  row: PollRow | undefined,
  rehearsal: SetRehearsal & { replies: { memberId: string; reply: string }[] },
  cast: Cast,
  reader: PollReader,
): { again: RehearsalPollDto | null; canSuggestTime: boolean } {
  const { memberId, now } = reader;
  const called = calledMemberIds(
    { ...rehearsal, songIds: parseStringArray(rehearsal.songIds) },
    cast.partsBySongId,
    cast.memberIds,
  );
  const reply = rehearsal.replies.find((r) => r.memberId === memberId)?.reply;
  const wishes = (row && pollNow(row, rehearsal, cast, now)?.times) ?? [];
  // While everybody is asked the poll itself has room for more, as long as a time is left. Once it was decided the time stays.
  const isFree =
    !row ||
    (row.state === 'open' && wishes.length === 0) ||
    (row.state === 'asked' &&
      wishes.length < LIMITS.suggestionsPerPoll &&
      !wishes.some((time) => saidYes(time, memberId)));
  return {
    again: row ? toPollDto(row, rehearsal, cast, reader) : null,
    canSuggestTime:
      isFree &&
      called.includes(memberId) &&
      (reply === 'late' || reply === 'no') &&
      rehearsal.startsAt.getTime() > now,
  };
}

/** The nearest day to answer by first, one whose times have all passed last. */
export const byAnswerDay = (a: RehearsalPollDto, b: RehearsalPollDto) =>
  Number(a.times.length === 0) - Number(b.times.length === 0) ||
  a.answerBy.localeCompare(b.answerBy) ||
  (a.times[0]?.startsAt ?? '').localeCompare(b.times[0]?.startsAt ?? '');

/** For whoever looks after the show, about one with a time ahead. `rehearsal`: its rehearsal, if it has one. */
export function toOverviewPoll(
  { id, answerBy }: PollRow,
  rehearsal: SetTime | null,
  current: PollNow,
  refs: (memberIds: string[]) => PersonRefDto[],
): OverviewPollDto {
  const { isOpen, times, called } = current;
  const hasAnswered = (id: string) => times.some((time) => answerOf(time, id));
  return {
    id,
    state: isOpen ? 'open' : 'asked',
    startsAt: rehearsal && rehearsal.startsAt.toISOString(),
    firstSong: current.firstSong,
    songs: current.songIds.length,
    fullCast: current.fullCast,
    times: times.map((time) => ({
      startsAt: time.startsAt.toISOString(),
      nobodyMissing: isOpen && nobodyMissing(called, said(time)),
    })),
    answerBy,
    called: called.length,
    waitingFor: refs(isOpen ? called.filter((id) => !hasAnswered(id)) : []),
    askedBy: refs(
      isOpen ? [] : called.filter((id) => times.some((t) => saidYes(t, id))),
    ),
  };
}

const said = (time: PollTimeRow) =>
  time.answers.map(({ memberId, reply }) => ({
    memberId,
    reply: reply as RehearsalReply,
  }));

function countOf(
  { answers }: PollTimeRow,
  called: string[],
): NonNullable<PollTimeDto['counts']> {
  const count = (reply: RehearsalReply) =>
    answers.filter((answer) => answer.reply === reply).length;
  return {
    yes: count('yes'),
    late: count('late'),
    no: count('no'),
    none: called.length - answers.length,
  };
}
