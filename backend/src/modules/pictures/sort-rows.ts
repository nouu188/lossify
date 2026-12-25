import { parseDriveRefs, parseStringArray } from '../../common/json-columns';
import type { Db, Tx } from '../../database/prisma.service';
import type { PictureAlbum, PictureSort } from '../../generated/prisma/client';
import type { AlbumFolder } from './folder-walk';
import { shownIn } from './hidden-pictures';
import { isHidden, withoutOut } from './sort-portions';
import type { PortionState } from './sort-portions';

/** A portion without its pictures: enough to count and to hand out. */
export interface PortionRow extends PortionState {
  albumId: string;
}
const LIGHT = {
  id: true,
  albumId: true,
  position: true,
  letters: true,
  takenById: true,
  takenAt: true,
  answeredAt: true,
} as const;

/** Nobody has the portion any more, and nothing says who had it. */
export const FREE = {
  takenById: null,
  takenAt: null,
  answeredAt: null,
} as const;

/** The albums that are being sorted and are still in the show, in the order in which they were added to the sorting. */
export async function sortedAlbums(
  db: Db,
  { spaceId, albumIds }: Pick<PictureSort, 'spaceId' | 'albumIds'>,
): Promise<PictureAlbum[]> {
  const ids = parseStringArray(albumIds);
  const rows = await db.pictureAlbum.findMany({
    where: { spaceId, id: { in: ids } },
  });
  return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

/** Those of them that are a folder in Google Drive. */
export const foldersOf = (albums: PictureAlbum[]): AlbumFolder[] =>
  albums.flatMap(({ id, folderId, folderKey }) =>
    folderId
      ? [{ albumId: id, driveId: folderId, resourceKey: folderKey }]
      : [],
  );

export interface SortRows {
  sort: PictureSort;
  /** In the order in which they were added. Only what a page can show: not an album of which every picture is hidden. */
  albumIds: string[];
  /** Only those of these albums: what lies in an album that was removed counts nowhere. */
  portions: PortionRow[];
}
/** null: nobody sorts here. That is also so when none of its albums is left. An undo brings them back, and all of it with them. */
export async function sortRows(
  db: Db,
  spaceId: string,
): Promise<SortRows | null> {
  const sort = await db.pictureSort.findUnique({ where: { spaceId } });
  if (!sort) return null;
  const isShown = await shownIn(db, spaceId);
  const albumIds = (await sortedAlbums(db, sort))
    .filter(
      ({ folderId, files }) => folderId || parseDriveRefs(files).some(isShown),
    )
    .map((album) => album.id);
  if (albumIds.length === 0) return null;
  const portions = await db.picturePortion.findMany({
    where: { spaceId, albumId: { in: albumIds } },
    select: LIGHT,
    orderBy: { position: 'asc' },
  });
  return { sort, albumIds, portions };
}

/** Where a picture that people can see stands. null: it is in none of these albums. */
export async function placeOf(
  db: Db,
  { sort, albumIds }: SortRows,
  driveId: string,
): Promise<{ id: string; letters: string; at: number } | null> {
  const rows = await db.picturePortion.findMany({
    where: { spaceId: sort.spaceId, albumId: { in: albumIds } },
    select: { id: true, letters: true, pictures: true },
  });
  for (const { id, letters, pictures } of rows) {
    const at = parseDriveRefs(pictures).findIndex(
      (ref, i) => ref.driveId === driveId && !isHidden(letters[i]),
    );
    if (at !== -1) return { id, letters, at };
  }
  return null;
}

/**
 * Brings the letters in line with what is there by now: with HiddenPicture, with the albums of single pictures, and with
 * the albums that are being sorted. In the same transaction as every change of one of them.
 */
export async function settleLetters(tx: Tx, spaceId: string): Promise<void> {
  const sort = await tx.pictureSort.findUnique({ where: { spaceId } });
  if (!sort) return;
  const albums = await sortedAlbums(tx, sort);
  const isShown = await shownIn(tx, spaceId);
  const isGone = goneFrom(albums);
  const portions = await tx.picturePortion.findMany({
    where: { spaceId, albumId: { in: albums.map((album) => album.id) } },
    select: { id: true, albumId: true, letters: true, pictures: true },
    orderBy: { position: 'asc' },
  });
  const changed = withoutOut(
    portions.map((one) => ({ ...one, pictures: parseDriveRefs(one.pictures) })),
    (albumId, driveId) => !isShown({ driveId }) || isGone(albumId, driveId),
  );
  for (const { id, letters } of changed)
    await tx.picturePortion.update({ where: { id }, data: { letters } });
}

/** Of an album of single pictures its list is the truth. What lies in a folder only Google knows. */
export function goneFrom(
  albums: PictureAlbum[],
): (albumId: string, driveId: string) => boolean {
  const lists = new Map(
    albums
      .filter((album) => !album.folderId)
      .map(({ id, files }) => [
        id,
        new Set(parseDriveRefs(files).map((ref) => ref.driveId)),
      ]),
  );
  return (albumId, driveId) => lists.get(albumId)?.has(driveId) === false;
}
