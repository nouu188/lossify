import { SORT } from '../../contracts/api';
import type { DriveRef } from '../../contracts/api';

// From what Google names to the order in which people see it. Pure: no database, no network, no clock.

/** One file as Google describes it. Nothing of it is stored but the id and the key. */
export interface ListedPicture extends DriveRef {
  albumId: string;
  /** The folder it lies in: names and clocks are compared only inside one. */
  folderId: string;
  name: string;
  /** "2026:12:20 19:41:07", the clock of the camera. Null: a chat app has removed it. */
  takenAt: string | null;
  camera: string | null;
  checksum: string | null;
  mimeType: string;
  hasPreview: boolean;
}

/** RAW files of cameras. Google calls some of them image/x-…, so the ending of the name decides as well. */
const RAW_NAME =
  /\.(cr2|cr3|crw|nef|nrw|arw|srf|sr2|dng|raf|orf|rw2|pef|srw|3fr|iiq)$/i;
const RAW_TYPE = /^image\/x-(?!png|ms-bmp|icon)/i;
const isRaw = ({ name, mimeType }: ListedPicture): boolean =>
  RAW_NAME.test(name) || RAW_TYPE.test(mimeType);
/** The same for a RAW file and the JPG that the camera wrote beside it. */
const shotOf = ({ folderId, name }: ListedPicture): string =>
  `${folderId}/${name.replace(/\.[^.]+$/, '').toLowerCase()}`;

/** A burst: the same camera in the same folder, at most this far apart. It is not cut between two people. */
const BURST_SECONDS = 3;
const BURST_MAX = 12;

function secondsOf(takenAt: string): number {
  const [year, month, ...rest] = (takenAt.match(/\d+/g) ?? []).map(Number);
  const [day, hours, minutes, seconds] = rest;
  return Date.UTC(year, month - 1, day, hours, minutes, seconds) / 1000;
}
const text = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
});
/** Places in the order in which they come. */
const placesOf = (ids: readonly string[]): Map<string, number> =>
  new Map([...new Set(ids)].map((id, i) => [id, i]));

export interface Placed extends ListedPicture {
  /** Belongs to the picture before it. */
  sticks: boolean;
}
export interface Arranged {
  /** In the order in which people see them. */
  pictures: Placed[];
  /** RAW files beside their picture. */
  raw: number;
  /** The same file twice. */
  doubles: number;
  /** Google has no preview of them. */
  unreadable: number;
}

/**
 * What cannot or need not be shown goes out, the rest is put in order: album, folder, camera, time. `known`: the ids that
 * are stored already. They always stay, and the copies of them go, wherever those lie.
 */
export function arrange(
  files: readonly ListedPicture[],
  known: ReadonlySet<string> = new Set(),
): Arranged {
  // Of a file that is named twice the first one counts, but a shortcut to it (without a checksum) knows less.
  const once = new Map<string, ListedPicture>();
  for (const file of files) {
    const before = once.get(file.driveId);
    if (!before || (!before.checksum && file.checksum))
      once.set(file.driveId, file);
  }
  const all = [...once.values()];
  const left = { raw: 0, doubles: files.length - all.length, unreadable: 0 };
  const stored = all.filter((file) => known.has(file.driveId));
  const visible = all.filter((file) => !isRaw(file) && file.hasPreview);
  const shown = new Set([...stored, ...visible].map(shotOf));
  // A stored RAW file keeps its place when the picture beside it arrives later.
  const storedRaw = new Set(stored.filter(isRaw).map(shotOf));
  const checksums = new Set(stored.flatMap((file) => file.checksum ?? []));

  const kept = all.filter((file) => {
    if (known.has(file.driveId)) return true;
    if (file.checksum && checksums.has(file.checksum)) {
      left.doubles++;
      return false;
    }
    if ((isRaw(file) ? shown : storedRaw).has(shotOf(file))) {
      left.raw++;
      return false;
    }
    if (!file.hasPreview) {
      left.unreadable++;
      return false;
    }
    if (file.checksum) checksums.add(file.checksum);
    return true;
  });
  return { ...left, pictures: inOrder(kept) };
}

function inOrder(files: readonly ListedPicture[]): Placed[] {
  const albums = placesOf(files.map((file) => file.albumId));
  const folders = placesOf(files.map((file) => file.folderId));
  const sorted = files
    .map((file) => ({
      file,
      album: albums.get(file.albumId)!,
      folder: folders.get(file.folderId)!,
      at: file.takenAt ? secondsOf(file.takenAt) : null,
    }))
    .sort(
      (a, b) =>
        a.album - b.album ||
        a.folder - b.folder ||
        // Without a time: behind the others of the folder, by name.
        Number(a.at === null) - Number(b.at === null) ||
        (a.at === null || b.at === null
          ? 0
          : text.compare(a.file.camera ?? '', b.file.camera ?? '') ||
            a.at - b.at) ||
        text.compare(a.file.name, b.file.name),
    );
  let burst = 0;
  return sorted.map(({ file, folder, at }, i) => {
    const before = i > 0 ? sorted[i - 1] : null;
    const isNear =
      before !== null &&
      before.at !== null &&
      at !== null &&
      before.folder === folder &&
      before.file.camera === file.camera &&
      at - before.at <= BURST_SECONDS;
    burst = isNear && burst < BURST_MAX ? burst + 1 : 1;
    return { ...file, sticks: burst > 1 };
  });
}

/**
 * Portions of about `size`: never through a burst, never across two albums. A small rest goes to the one before it, so a
 * portion has 14 to 64 pictures (fewer only where an album has no more).
 */
export function portionsOf<T extends { sticks: boolean; albumId: string }>(
  pictures: readonly T[],
  size: number = SORT.perPerson,
): T[][] {
  const portions: T[][] = [];
  const endAlbum = () => {
    const [before, rest] = portions.slice(-2);
    if (!rest || rest.length >= size / 3) return;
    if (before[0].albumId !== rest[0].albumId) return;
    portions.pop();
    before.push(...rest);
  };
  for (const picture of pictures) {
    const last = portions.at(-1);
    const isSameAlbum = last?.[0].albumId === picture.albumId;
    if (last && isSameAlbum && (last.length < size || picture.sticks)) {
      last.push(picture);
      continue;
    }
    if (last && !isSameAlbum) endAlbum();
    portions.push([picture]);
  }
  endAlbum();
  return portions;
}
