import { parseArgs } from 'node:util';
import { loadEnv, wrongAddress } from '../src/config/env';
import { copyDatabase } from '../src/database/online/move';
import { say } from './say';

const USAGE =
  'Usage: yarn db:move --from <address> --to <address>, for example --from file:./prod.db --to libsql://…';

/**
 * Copies the whole database with its pictures from a file to an empty one online, or back. The token of the one online stands in
 * DATABASE_TOKEN. Nothing is deleted. Stop the server of the old place first: what people save there afterwards stays there.
 */
say(async () => {
  const { from, to } = parseArgs({
    options: { from: { type: 'string' }, to: { type: 'string' } },
  }).values;
  if (!from || !to) throw new Error(USAGE);
  for (const url of [from, to]) {
    const wrong = wrongAddress(url);
    if (wrong) throw new Error(`An address ${wrong}.\n${USAGE}`);
  }
  const { DATABASE_TOKEN: token } = loadEnv();
  const { rows, pictures, missing } = await copyDatabase(
    { url: from, token },
    { url: to, token },
  );
  return [
    `Copied and compared: ${rows} rows and ${pictures} backstage pictures.`,
    ...(missing > 0
      ? [`${missing} pictures were not whole in the old place either.`]
      : []),
    'The old place is as it was. Start the server with the new address in DATABASE_URL.',
  ].join('\n');
});
