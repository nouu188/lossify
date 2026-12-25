import { readNewClub, startClub } from '../src/common/new-club';
import type { NewClub } from '../src/common/new-club';
import { sameName } from '../src/contracts/logic';
import { aboutClub, listClubs, run } from './clubs';

const USAGE = 'Usage: yarn club:create "<club name>" <admin email>';

/** Starts a real club for its admin. Run from backend/, after `yarn db:deploy`. */
run(async (prisma, env, [nameArg, emailArg, ...rest]) => {
  if (!nameArg || !emailArg || rest.length > 0) throw new Error(USAGE);
  let club: NewClub;
  try {
    club = readNewClub(nameArg, emailArg);
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${USAGE}`);
  }
  const { name, email } = club;

  const same = (await listClubs(prisma)).filter((c) => sameName(c.name, name));
  if (same.length > 0)
    throw new Error(
      [
        `There is already a club called “${name}”:`,
        ...same.map(aboutClub),
        'If yours is another one, start it under a different name. Its admin can rename it in the app.',
      ].join('\n'),
    );
  await startClub(prisma, club);
  return [
    `Created “${name}”.`,
    `1. Open ${env.APP_ORIGIN} and sign in with Google as ${email}.`,
    `2. You're asked to join “${name}”. Choose Join. Until then the club has no admin.`,
    '3. Under Club, make an invite link or add people by email.',
  ].join('\n');
});
