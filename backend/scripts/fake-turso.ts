import { startFakeTurso } from '../test/helpers/fake-turso';

/*
 * The stand-in for a Turso database as a program of its own: for `yarn test:online`, and to try the way online on this
 * computer. It serves a SQLite file, which has to be there with its tables (`yarn db:deploy`) or gets them from the server.
 *
 *   npx tsx scripts/fake-turso.ts ./dev-online.db 5599 70
 *   DATABASE_URL=http://127.0.0.1:5599 DATABASE_TOKEN=stand-in-token-1234567890 yarn start:dev
 *
 * The last number is how long a trip takes, in milliseconds.
 */
export const TOKEN = 'stand-in-token-1234567890';

if (require.main === module) {
  const [file, port = '0', delayMs = '0'] = process.argv.slice(2);
  void startFakeTurso({
    file,
    token: TOKEN,
    port: Number(port),
    delayMs: Number(delayMs),
  }).then(({ url }) => {
    if (process.send) process.send({ url });
    else console.log(`Stand-in for Turso, only for tests: ${url}`);
  });
  // Started by a test that has ended.
  process.on('disconnect', () => process.exit());
}
