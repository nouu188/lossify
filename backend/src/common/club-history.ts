import type { ClubEventDto, ClubEventKind } from '../contracts/api';
import { DAY, MINUTE } from '../contracts/logic';
import { because } from '../contracts/problems';
import type { Tx } from '../database/prisma.service';
import type { Space } from '../generated/prisma/client';
import { AppError } from './app-error';
import { asJson, parseChanges } from './json-columns';

type Changes = ClubEventDto['changes'];

/** Doing the same thing again within this time does not write another line. */
const SAME_AGAIN = 10 * MINUTE;
/** Far more than anybody needs who runs a club. Without it, one person could fill the history with their own lines. */
const LINES_A_DAY = 300;
/**
 * Never refused by that limit. Nobody is kept in a club, and taking somebody's access away cannot wait until tomorrow.
 * There is no flood in it: each needs a person, a role or a picture to take away, and the link a line for ten minutes
 * (SAME_AGAIN).
 */
const ALWAYS = new Set<ClubEventKind>([
  'member-left',
  'member-removed',
  'invitations-taken-back',
  'requests-declined',
  'admin-removed',
  'show-admin-removed',
  'pictures-removed',
  'sort-removed',
  'invite-on',
  'invite-reset',
  'invite-off',
  'ask-link-on',
  'ask-link-reset',
  'ask-link-off',
  'show-admins-invite-off',
  'members-pictures-off',
]);
/** Done to one person after another, it stays one line with the number of them. */
const ADDED_UP: readonly ClubEventKind[] = [
  'invitations-taken-back',
  'requests-declined',
];

export interface ClubEventInput {
  workspaceId: string;
  kind: ClubEventKind;
  /** Who did it. The name is kept as it is now. */
  actor: { userId: string; name: string };
  /** Whom it is about. Somebody who never signed in is not named: their name would be half their address. */
  person?: { userId: string | null; user: { name: string } | null };
  /** The name of the show it is about. Left out when it is about the actor or the club. */
  subject?: string;
  spaceId?: string;
  changes?: Changes;
  count?: number;
  via?: NonNullable<ClubEventDto['via']>;
  /** Not stored. Never refused: an undo works once, so one that is refused would be lost. */
  isUndo?: true;
}

/**
 * One line in the history that club admins read. Takes the transaction of the change itself, so that there is
 * never a change without its line or a line without its change. Never pass an email address, an invite code or
 * anything a member wrote.
 */
export async function recordEvent(tx: Tx, event: ClubEventInput) {
  const { actor, person, changes, isUndo, ...rest } = event;
  const data = {
    ...rest,
    ...(person && { subject: person.user?.name, subjectId: person.userId }),
    actorId: actor.userId,
    actorName: actor.name,
  };
  const again = await sameAgain(tx, event);
  const soFar = again ? parseChanges(again.changes) : [];
  if (again && !isDateBack(soFar, changes)) {
    await tx.clubEvent.update({
      where: { id: again.id },
      data: {
        ...data,
        count: event.count && event.count + (again.count ?? 0),
        createdAt: new Date(),
        changes: changes && asJson(joined(soFar, changes)),
      },
    });
    return;
  }
  if (!isUndo) await assertNoFlood(tx, event);
  await tx.clubEvent.create({
    data: { ...data, changes: changes && asJson(changes) },
  });
}

/** An Undo: takes the people out of the line of ADDED_UP that counted them. A line that counts nobody any more goes. */
export async function uncountEvent(
  tx: Tx,
  {
    workspaceId,
    kind,
    actor,
    count,
  }: Pick<ClubEventInput, 'workspaceId' | 'kind' | 'actor'> & { count: number },
  /** When it was done. The line was written then, or brought up to date later. */
  doneAt: Date,
) {
  const line = await tx.clubEvent.findFirst({
    where: {
      workspaceId,
      kind,
      actorId: actor.userId,
      createdAt: { gte: doneAt },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  if (!line) return;
  const left = (line.count ?? 0) - count;
  if (left > 0)
    await tx.clubEvent.update({
      where: { id: line.id },
      data: { count: left },
    });
  else await tx.clubEvent.delete({ where: { id: line.id } });
}

/** The line this person wrote a moment ago about the same thing: a switch turned on, off and on again. */
async function sameAgain(tx: Tx, event: ClubEventInput) {
  const { workspaceId, kind, actor, person, spaceId, count } = event;
  // Two people who never signed in cannot be told apart, and two numbers of people are two things.
  if (person?.userId === null) return null;
  if (count !== undefined && !ADDED_UP.includes(kind)) return null;
  return tx.clubEvent.findFirst({
    where: {
      workspaceId,
      kind,
      actorId: actor.userId,
      subjectId: person?.userId ?? null,
      spaceId: spaceId ?? null,
      createdAt: { gte: new Date(Date.now() - SAME_AGAIN) },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
}

/** The date of a show decides what its admins may do. There and back again stays in the history as two lines. */
const isDateBack = (first: Changes, then: Changes = []): boolean => {
  const from = first.find((c) => c.field === 'date')?.before;
  return then.some((c) => c.field === 'date' && c.after === from);
};

/** From how it was at first to how it is now. What is back as it was is left out. */
function joined(first: Changes, then: Changes): Changes {
  const all = [...first, ...then];
  return [...new Set(all.map((c) => c.field))]
    .map((field) => {
      const steps = all.filter((c) => c.field === field);
      return {
        field,
        before: steps[0].before,
        after: steps[steps.length - 1].after,
      };
    })
    .filter((c) => c.before !== c.after);
}

async function assertNoFlood(
  tx: Tx,
  { workspaceId, kind, actor }: ClubEventInput,
) {
  if (ALWAYS.has(kind)) return;
  const lines = await tx.clubEvent.count({
    where: {
      workspaceId,
      actorId: actor.userId,
      createdAt: { gte: new Date(Date.now() - DAY) },
    },
  });
  if (lines >= LINES_A_DAY)
    throw new AppError(409, 'limit/reached', because('changed-a-lot'));
}

/** What the history says about an edited show. Its description and its cover are not worth a line. */
export function showChanges(
  before: Pick<Space, 'name' | 'eventAt' | 'venue'>,
  after: Pick<Space, 'name' | 'eventAt' | 'venue'>,
): Changes {
  const all: Changes = [
    { field: 'name', before: before.name, after: after.name },
    {
      field: 'date',
      before: before.eventAt.toISOString(),
      after: after.eventAt.toISOString(),
    },
    { field: 'venue', before: before.venue, after: after.venue },
  ];
  return all.filter((change) => change.before !== change.after);
}
