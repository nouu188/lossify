import { aboutClub, listClubs, run } from './clubs';

/** Every club on this server with its id, how many people and shows it has, and when somebody last signed in. */
run(async (prisma) => {
  const clubs = await listClubs(prisma);
  return clubs.length > 0
    ? clubs.map(aboutClub).join('\n')
    : 'There is no club yet.';
});
