import type {
  ReadinessCountDto,
  SongPart,
  StatsPartDto,
} from '../../contracts/api';
import {
  byName,
  canPlayPart,
  countReadiness,
  needsPeople,
  normalizeText,
  peopleOnSong,
} from '../../contracts/logic';

type Song = Parameters<typeof countReadiness>[0];
/** The songs of one show. */
interface ShowSongs {
  spaceId: string;
  songs: { parts: SongPart[] }[];
}

/** How ready people say they are, over all songs. */
export function sumReadiness(songs: Song[]): ReadinessCountDto {
  const sum = { ready: 0, nearly: 0, learning: 0, unsaid: 0 };
  for (const song of songs) {
    const count = countReadiness(song);
    sum.ready += count.ready;
    sum.nearly += count.nearly;
    sum.learning += count.learning;
    sum.unsaid += count.unknown;
  }
  return sum;
}

/** Songs that have everyone, and everyone says ready. */
export const countReadySongs = (songs: Song[]): number =>
  songs.filter((song) => {
    const { ready, total } = countReadiness(song);
    return !needsPeople(song.parts) && ready === total;
  }).length;

/** People who have not said how ready they are for one of their songs or more. */
export const countSilent = (songs: Song[]): number =>
  new Set(
    songs.flatMap(({ parts, takes }) =>
      peopleOnSong(parts).filter(
        (id) => !takes.some((t) => t.memberId === id && t.readiness),
      ),
    ),
  ).size;

/** Capitals make no other part, as in the club's own list. */
const keyOf = (name: string) => name.trim().toLocaleLowerCase();

/** What the songs need next to who can do it. The club's parts in its order, then those only songs use. */
export function partsNeeded(
  /** Soonest first. */
  shows: ShowSongs[],
  clubParts: string[],
  capabilities: string[][],
): StatsPartDto[] {
  const unused = { songs: 0, open: 0, openIn: null, people: 0, chose: 0 };
  const used = new Map<string, StatsPartDto>();
  for (const { spaceId, songs } of shows)
    for (const { parts } of songs) {
      const names = new Map(parts.map((p) => [keyOf(p.name), p.name]));
      const open = new Set(
        parts.filter((p) => p.memberIds.length === 0).map((p) => keyOf(p.name)),
      );
      for (const [key, name] of names) {
        const part = used.get(key) ?? { ...unused, name };
        part.songs++;
        if (open.has(key)) {
          part.open++;
          part.openIn ??= spaceId;
        }
        used.set(key, part);
      }
    }
  const inClub = new Set(clubParts.map(keyOf));
  const others = [...used].flatMap(([key, part]) =>
    inClub.has(key) ? [] : part,
  );
  // Few different words, many people: each word is compared once.
  const words = [...new Set(capabilities.flat())];
  return [
    ...clubParts.map((name) => ({
      ...(used.get(keyOf(name)) ?? unused),
      name,
    })),
    ...others.sort(byName),
  ]
    .map((part) => {
      const countWith = (fits: (word: string) => boolean) => {
        const fitting = new Set(words.filter(fits));
        return capabilities.filter((c) => c.some((w) => fitting.has(w))).length;
      };
      const name = normalizeText(part.name);
      return {
        ...part,
        people: countWith((word) => canPlayPart([word], part.name)),
        chose: countWith((word) => normalizeText(word) === name),
      };
    })
    .filter((part) => part.songs > 0 || part.people > 0);
}

/** How many songs, and in which shows, for everybody who is on at least one song. */
export function songsPerPerson(
  shows: ShowSongs[],
): Map<string, { songs: number; shows: string[] }> {
  const load = new Map<string, { songs: number; shows: string[] }>();
  for (const { spaceId, songs } of shows)
    for (const id of songs.flatMap((song) => peopleOnSong(song.parts))) {
      const count = load.get(id) ?? { songs: 0, shows: [] };
      count.songs++;
      if (!count.shows.includes(spaceId)) count.shows.push(spaceId);
      load.set(id, count);
    }
  return load;
}
