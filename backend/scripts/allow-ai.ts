import { findClub, nameOf, run } from './clubs';

const USAGE = 'Usage: yarn club:ai "<club name or id>" on|off';

/**
 * Lets a club use the AI key of this server, or takes that back. Clubs that people start in the app begin
 * without. "off" also stops an answer that is being written at its next step. Run from backend/.
 */
run(async (prisma, env, [wanted, state, ...rest]) => {
  if (!wanted || !/^(on|off)$/.test(state) || rest.length > 0)
    throw new Error(USAGE);
  const club = await findClub(prisma, wanted);
  const aiAllowed = state === 'on';
  await prisma.workspace.update({
    where: { id: club.id },
    data: { aiAllowed },
  });
  if (!aiAllowed) return `${nameOf(club)} can't use Lossify AI any more.`;
  return [
    `${nameOf(club)} may use Lossify AI. A club admin can turn it on under Club, Settings.`,
    ...(env.ANTHROPIC_API_KEY
      ? []
      : ['This server has no ANTHROPIC_API_KEY yet, so it stays off.']),
  ].join('\n');
});
