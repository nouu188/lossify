import { normalizeText } from '../../contracts/logic';
import type { Prisma } from '../../generated/prisma/client';

/** Songs where every typed word starts a word of the title or artist, whatever the accents or capitals. */
export function songsMatching(typed: string): Prisma.SpaceSongWhereInput {
  const words = normalizeText(typed);
  // Only signs such as "??": an empty OR matches nothing.
  if (!words) return { OR: [] };
  return {
    // dedupeKey is "title|artist", already folded the same way as the typed words.
    AND: words.split(' ').map((word) => ({
      OR: [
        { dedupeKey: { startsWith: word } },
        { dedupeKey: { contains: ` ${word}` } },
        { dedupeKey: { contains: `|${word}` } },
      ],
    })),
  };
}
