import type { DriveRef } from '../../contracts/api';

/** What an undo is about, of one album. The rest of the row (its name) stays as it is by now. */
export interface AlbumContent {
  folderId: string | null;
  folderKey: string | null;
  files: DriveRef[];
}

const find = (files: DriveRef[], { driveId }: DriveRef) =>
  files.find((file) => file.driveId === driveId);
const has = (files: DriveRef[], file: DriveRef) =>
  find(files, file) !== undefined;
const keyIn = (files: DriveRef[], file: DriveRef) =>
  find(files, file)?.resourceKey ?? null;

/**
 * Takes one change of an album back, and only this change: what others or the same person did since stays. A picture
 * comes back before the one that stood behind it. Undone from the newest on, as the page does it, that is its old place.
 * In another order two of them can end up the wrong way round, because none of the changes knows the pictures that were
 * gone before it. null: there is (or stays) no album.
 */
export function takeBack<T extends AlbumContent>(
  before: T | null,
  after: T | null,
  now: T | null,
): T | null {
  if (!before) {
    if (!now || now.folderId) return null;
    const files = now.files.filter((file) => !has(after?.files ?? [], file));
    return files.length > 0 ? { ...now, files } : null;
  }
  if (before.folderId) {
    if (!after) return now ?? before;
    if (!now) return null;
    return now.folderKey === after.folderKey
      ? { ...now, folderKey: before.folderKey }
      : now;
  }
  const then = after?.files ?? [];
  const files = (now?.files ?? [])
    .filter((file) => has(before.files, file) || !has(then, file))
    // A key that this change brought goes again.
    .map((file) =>
      has(before.files, file) &&
      has(then, file) &&
      file.resourceKey === keyIn(then, file)
        ? { ...file, resourceKey: keyIn(before.files, file) }
        : file,
    );
  before.files.forEach((file, i) => {
    if (has(then, file) || has(files, file)) return;
    const next = before.files.slice(i + 1).find((later) => has(files, later));
    const at = next
      ? files.findIndex((one) => one.driveId === next.driveId)
      : files.length;
    files.splice(at, 0, file);
  });
  return files.length > 0 ? { ...(now ?? before), files } : null;
}
