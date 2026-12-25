import type { SpaceAccess } from '../../common/access.service';
import {
  AppError,
  fieldError,
  forbidden,
  notFound,
  validation,
} from '../../common/app-error';
import { assertRoom } from '../../common/limits';
import type { RehearsalRow } from '../../common/mappers';
import { LIMITS } from '../../contracts/api';
import type { PollTimeDto, RehearsalPollDto } from '../../contracts/api';
import { endsSameDay } from '../../contracts/logic';
import { because, why } from '../../contracts/problems';
import type { Because } from '../../contracts/problems';
import type { PollTimeRow } from './poll-loader';
import { TIMES_MAX } from './poll-mapper';
import { toRehearsalDtos, viewerOf } from './rehearsals.service';
import type { RehearsalContext } from './rehearsals.service';

/*
 * What is refused while the time of a rehearsal is being chosen, and with which reason. Who may set or take off a time says
 * poll-mapper.ts, once for the page and for the server.
 */

/** What decides about the times of a rehearsal that is being changed. */
export interface Choice {
  id: string;
  /** When it is now. null: it has no time yet. */
  rehearsal: RehearsalRow | null;
  minutes: number;
  /** Who is needed. */
  called: string[];
  /** Those ahead that stay on the list. */
  times: PollTimeRow[];
  answerBy: string;
}

export const hasBegun = ({
  startsAt,
}: Pick<RehearsalRow, 'startsAt'>): boolean => startsAt.getTime() <= Date.now();

export function assertRoomForPoll(total: number): void {
  const max = LIMITS.pollsPerShow;
  assertRoom(total, max, because('poll/max', { max }));
}

/** Members share one number, and whoever runs it has another, so that neither takes the room of the other. */
export function assertRoomForTimes(
  { canManage, member }: SpaceAccess,
  times: PollTimeRow[],
  added: number,
): void {
  if (added === 0) return;
  const suggested = times.filter((time) => time.suggestedById !== null);
  if (canManage) {
    const max = LIMITS.timesPerPoll;
    const ours = times.length - suggested.length;
    return assertRoom(ours + added, max, because('poll/max-times', { max }));
  }
  const own = suggested.filter((time) => time.suggestedById === member.id);
  const full = because('poll/full');
  assertRoom(times.length + added, TIMES_MAX, full);
  assertRoom(suggested.length + added, LIMITS.suggestionsPerPoll, full);
  assertRoom(own.length + added, LIMITS.suggestionsPerMember, full);
}

/** Refuses times at which there can be no such rehearsal. */
export function assertPossible(
  { canManage, space, workspace }: SpaceAccess,
  { minutes, rehearsal }: Choice,
  starts: string[],
  pathOf: (index: number) => string,
): void {
  const refusal = (start: number) => {
    if (start <= Date.now()) return why('time/past');
    if (!endsSameDay(start, minutes, workspace.timezone))
      return why('poll/past-midnight');
    if (start === rehearsal?.startsAt.getTime())
      return why('poll/present-time');
    // Whoever runs it gets a warning instead.
    if (!canManage && start > space.eventAt.getTime())
      return why('poll/after-show');
    return null;
  };
  const errors = starts.flatMap((at, i) => {
    const message = refusal(Date.parse(at));
    return message ? [fieldError(pathOf(i), message)] : [];
  });
  if (errors.length > 0) throw validation(errors);
}

export function closed(
  rehearsal: RehearsalRow,
  ctx: RehearsalContext,
  access: SpaceAccess,
  reason: Because = hasBegun(rehearsal)
    ? because('poll/over')
    : because('poll/set-already'),
): AppError {
  return new AppError(409, 'poll/closed', reason, {
    current: toRehearsalDtos([rehearsal], ctx, viewerOf(access))[0],
  });
}

/** The time of its rehearsal stands. Only for people who read that somebody had suggested another one. */
export function notChoosing(
  { rehearsal, ctx }: { rehearsal: RehearsalRow | null; ctx: RehearsalContext },
  access: SpaceAccess,
): AppError {
  if (!rehearsal) throw notFound(because('rehearsal/not-here'));
  return closed(rehearsal, ctx, access, because('poll/over'));
}

/** One of the times ahead, or 409 with those that are left. */
export function timeOf(poll: RehearsalPollDto, timeId: string): PollTimeDto {
  const time = poll.times.find((t) => t.id === timeId);
  if (!time)
    throw new AppError(409, 'poll/time-gone', because('poll/time-gone'), {
      current: poll,
    });
  return time;
}

export function assertNeeded(called: string[], { member }: SpaceAccess): void {
  if (!called.includes(member.id))
    throw forbidden(because('rehearsal/you-not-called'));
}

export function whyNotSet(
  { state, location, fullCast, songIds, calledMemberIds }: RehearsalPollDto,
  { suggestedBy }: PollTimeDto,
  { canManage, member }: SpaceAccess,
): Because {
  if (canManage && !fullCast && songIds.length === 0)
    return because('song/none');
  if (!calledMemberIds.includes(member.id))
    return because('rehearsal/you-not-called');
  return state !== 'open' || suggestedBy || location === ''
    ? because('poll/ask-admin')
    : because('poll/someone-missing');
}

export function whyNotRemoved(
  { state, times }: RehearsalPollDto,
  { suggestedBy }: PollTimeDto,
  { canManage, member }: SpaceAccess,
): Because {
  const isTheirs = canManage || suggestedBy?.memberId === member.id;
  if (state !== 'open' || !isTheirs) return because('poll/not-your-time');
  return times.length === 1
    ? because('poll/last-time')
    : because('poll/others-answered');
}
