import { isOnline, loadEnv } from '../src/config/env';
import { tryOut } from '../src/database/online/try-out';
import { say } from './say';

/** Whether a real database online does what this server needs: DATABASE_URL and DATABASE_TOKEN. The first thing to run with it. */
say(async () => {
  const env = loadEnv();
  if (!isOnline(env.DATABASE_URL))
    return 'DATABASE_URL is a file: there is nothing to try.';
  const found = await tryOut(env.DATABASE_URL, env.DATABASE_TOKEN);
  if (!found.every(({ isFine }) => isFine)) process.exitCode = 1;
  return [
    ...found.map(
      ({ what, isFine, detail }) =>
        `${isFine ? 'OK    ' : 'WRONG '} ${what}: ${detail}`,
    ),
    process.exitCode
      ? 'Do not use this database yet.'
      : 'This database does what Lossify needs.',
  ].join('\n');
});
