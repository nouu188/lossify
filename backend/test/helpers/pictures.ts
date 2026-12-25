import { readdirSync } from 'node:fs';
import type { PrismaService } from '../../src/database/prisma.service';
import { PICTURES } from '../../src/database/online/own-tables';
import type { PictureFiles } from '../../src/modules/backstage/picture-files';
import type { PictureStore } from '../../src/modules/backstage/picture-store';

/** Names of the files that lie in the store. Online they are rows of a table, and get the names that files would have. */
export async function storedFiles(
  store: PictureStore,
  { online }: PrismaService,
): Promise<string[]> {
  if (!online) return readdirSync((store as PictureFiles).dir);
  const sql = `SELECT id, size FROM "${PICTURES}"`;
  const [{ rows }] = await online.ask([{ sql }]);
  return rows.map(
    ([id, size]) => `${id as string}${size === 'small' ? '.small' : ''}.jpg`,
  );
}

/** A drawn JPEG, 36 by 64: the smallest thing that the server takes for a picture. */
export const A_PICTURE = Buffer.from(
  [
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBM',
    'S0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZT',
    'fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAAR',
    'CABAACQDASIAAhEBAxEB/8QAGQABAQEBAQEAAAAAAAAAAAAAAAUGBAIH/8QALBAAAQMBBgUC',
    'BwAAAAAAAAAAAAECAxEEBRUhY6IGEhNx4RRRIjJBQmGRof/EABkBAAIDAQAAAAAAAAAAAAAA',
    'AAACAQMEBf/EAB4RAAICAgIDAAAAAAAAAAAAAAABAgMRURITFDFB/9oADAMBAAIRAxEAPwDP',
    'gA1CAAAAAAADqsF3z3hKscCJ8KVc52TW9zlNlw02NLoYrKcznOV9FrnX+ZUK5y4rIyWWTLRw',
    'tMyNXQWhsr0+1zeWvZarmQXNcxyteitc1aKipRUU+jmO4nbGl61ZTmdG1X0Wuef6yoJXNt4Z',
    'MlgkAAvEBQuq9prte7lTqRO+aNVpn7p7KesK1tvkYVrbfJnd9TWGy3qnorWjimFI19NBI6T6',
    'dSiIn5yVa9jNTTSWiV0sz1e9y1VVO/Ctbb5GFa23yRG2qPpkuqx/CaClhWtt8gbyK9kdM9FE',
    'AHMNwAAAAAAH/9k=',
  ].join(''),
  'base64',
);

/** The body of `PUT …/backstage/:pictureId`, as the page sends it. `files`: something else in their place, or nothing. */
export function aBackstagePicture(
  fields: Record<string, string> = {},
  files: Partial<Record<'picture' | 'small', Buffer<ArrayBuffer> | null>> = {},
): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  for (const size of ['picture', 'small'] as const) {
    const { [size]: bytes = A_PICTURE } = files;
    if (bytes)
      form.append(size, new Blob([bytes], { type: 'image/jpeg' }), size);
  }
  return form;
}
