import { englishOf } from '../src/common/app-error';
import { textsFor } from '../src/common/texts';
import {
  DEFAULT_TIMEZONE,
  addMembersByEmailSchema,
  updateWorkspaceSchema,
} from '../src/contracts/api';
import { DEFAULT_LANGUAGE } from '../src/contracts/language';
import { sameName } from '../src/contracts/logic';
import { aboutClub, listClubs, run } from './clubs';

const USAGE = 'Usage: yarn club:create "<club name>" <admin email>';

/**
 * Starts a real club: its parts, its time zone and one admin, who signs in with Google and accepts the invitation.
 * There is no invite link until that admin makes one. The club may use Lossify AI, if the server has a key.
 * Run from backend/, after `yarn db:deploy`.
 */
run(async (prisma, env, [nameArg, emailArg, ...rest]) => {
  if (!nameArg || !emailArg || rest.length > 0) throw new Error(USAGE);
  const club = updateWorkspaceSchema.safeParse({ name: nameArg });
  const admin = addMembersByEmailSchema.safeParse({ emails: [emailArg] });
  const problem = club.error?.issues[0] ?? admin.error?.issues[0];
  if (problem) throw new Error(`${englishOf(problem.message)}.\n${USAGE}`);
  const name = club.data?.name as string;
  const email = admin.data?.emails[0] as string;

  const same = (await listClubs(prisma)).filter((c) => sameName(c.name, name));
  if (same.length > 0)
    throw new Error(
      [
        `There is already a club called “${name}”:`,
        ...same.map(aboutClub),
        'If yours is another one, start it under a different name. Its admin can rename it in the app.',
      ].join('\n'),
    );
  await prisma.workspace.create({
    data: {
      name,
      timezone: DEFAULT_TIMEZONE,
      // Its admin has not chosen a language yet.
      parts: textsFor(DEFAULT_LANGUAGE).firstParts,
      aiAllowed: true,
      members: { create: { email, role: 'admin', capabilities: [] } },
    },
  });
  return [
    `Created “${name}”.`,
    `1. Open ${env.APP_ORIGIN} and sign in with Google as ${email}.`,
    `2. You're asked to join “${name}”. Choose Join. Until then the club has no admin.`,
    '3. Under Club, make an invite link or add people by email.',
  ].join('\n');
});
