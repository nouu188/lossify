import { aboutClub, findClub, nameOf, run } from './clubs';

const USAGE = 'Usage: yarn club:delete <club id> [--yes]';

/**
 * Deletes a club with everything in it, for example one that somebody tried out and left. Its people keep their
 * accounts and can start another one. Says first what would go; only `--yes` deletes. Run from backend/.
 */
run(async (prisma, _env, [id, sure, ...rest]) => {
  if (!id || (sure && sure !== '--yes') || rest.length > 0)
    throw new Error(USAGE);
  const club = await findClub(prisma, id);
  // Two clubs can have the same name, and this cannot be undone.
  if (club.id !== id || !sure)
    return [
      aboutClub(club),
      `Nothing is deleted yet. To delete it for good: yarn club:delete ${club.id} --yes`,
    ].join('\n');
  await prisma.workspace.delete({ where: { id } });
  return `${nameOf(club)} is deleted.`;
});
