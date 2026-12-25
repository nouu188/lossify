import { resolve } from 'node:path';

/** Where the pictures lie. A file of its own, without decorators: `yarn db:backup` names the folder, from wherever it runs. */
export const picturesOf = (databaseUrl: string): string =>
  resolve(`${databaseUrl.replace(/^file:/, '')}.pictures`);
