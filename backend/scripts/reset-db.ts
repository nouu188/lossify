import 'dotenv/config';
import { assertFile } from './only-a-file';
import { say } from './say';

/** The first step of `yarn db:reset`. */
say(() => {
  assertFile(process.env.DATABASE_URL);
  return Promise.resolve('Deleting everything in the file of DATABASE_URL.');
});
