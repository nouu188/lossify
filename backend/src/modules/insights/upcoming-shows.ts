import { parseLineup, parseParts } from '../../common/json-columns';
import { bySpace } from '../../common/mappers';
import type { LineupSection, Readiness, SongPart } from '../../contracts/api';
import { lineupSongIds, todayYmd, zonedToInstant } from '../../contracts/logic';
import type { Db } from '../../database/prisma.service';
import type { Space } from '../../generated/prisma/client';
import type { Visible } from './insight-scope';

export interface ShowSong {
  id: string;
  spaceId: string;
  title: string;
  recordingUrl: string | null;
  tone: string | null;
  durationSec: number | null;
  parts: SongPart[];
  /** Only answers about how ready somebody is. */
  takes: { memberId: string; readiness: Readiness | null }[];
}

export interface UpcomingShow {
  space: Space;
  members: { memberId: string; role: string }[];
  /** Ideas included. */
  songs: ShowSong[];
  lineup: LineupSection[];
  /** In running order. */
  lineupSongs: ShowSong[];
}

/** Only the lineup, as the counts in song-counts.ts take it. */
export const lineupsOf = (shows: UpcomingShow[]) =>
  shows.map(({ space, lineupSongs }) => ({
    spaceId: space.id,
    songs: lineupSongs,
  }));

/** Shows that are not over (their day counts to the end, logic.showPhase), soonest first. */
export async function loadUpcomingShows(
  db: Db,
  visible: Visible,
  now: number,
  tz: string,
): Promise<UpcomingShow[]> {
  const today = zonedToInstant(todayYmd(tz, now), '00:00', tz);
  const upcoming = { ...visible.shows, eventAt: { gte: today } };
  const spaces = await db.space.findMany({
    where: upcoming,
    orderBy: [{ eventAt: 'asc' }, { id: 'asc' }],
  });
  if (spaces.length === 0) return [];
  const members = await db.spaceMember.findMany({
    where: { space: upcoming },
    select: { spaceId: true, memberId: true, role: true },
  });
  const songs = await db.spaceSong.findMany({
    where: { space: upcoming },
    select: {
      id: true,
      spaceId: true,
      title: true,
      recordingUrl: true,
      tone: true,
      durationSec: true,
      parts: true,
    },
  });
  const takes = await db.songTake.findMany({
    where: { readiness: { not: null }, songId: { in: songs.map((s) => s.id) } },
    select: { songId: true, memberId: true, readiness: true },
  });

  const songById = new Map(
    songs.map((song): [string, ShowSong] => [
      song.id,
      { ...song, parts: parseParts(song.parts), takes: [] },
    ]),
  );
  for (const { songId, memberId, readiness } of takes)
    songById
      .get(songId)
      ?.takes.push({ memberId, readiness: readiness as Readiness });
  const membersOf = bySpace(members);
  const songsOf = bySpace([...songById.values()]);
  return spaces.map((space) => {
    const lineup = parseLineup(space.lineup);
    return {
      space,
      members: membersOf.get(space.id) ?? [],
      songs: songsOf.get(space.id) ?? [],
      lineup,
      lineupSongs: lineupSongIds(lineup).flatMap(
        (id) => songById.get(id) ?? [],
      ),
    };
  });
}
